import {
  BatchDeleteEvaluationJobCommand,
  CreateEvaluationJobCommand,
  type EvaluationDatasetMetricConfig,
  type EvaluationSummary,
  type EvaluationTaskType,
  GetEvaluationJobCommand,
  type GetEvaluationJobResponse,
  ListEvaluationJobsCommand,
  StopEvaluationJobCommand,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';
import { arnResourceId, toIsoString } from './build-assess-format.js';

export const EVALUATION_TASK_TYPES = [
  'Generation',
  'Summarization',
  'QuestionAndAnswer',
  'Classification',
] as const satisfies readonly EvaluationTaskType[];
export type EvaluationTaskTypeValue = (typeof EVALUATION_TASK_TYPES)[number];

/** The emulator answers 5 jobs per page unless asked for more. */
const LIST_PAGE_SIZE = 100;

export interface EvaluationJobSummaryDto {
  arn: string;
  /** The last segment of the ARN; the emulator refuses it where it takes the ARN. */
  id: string;
  name: string;
  status: string | null;
  /** Automated or Human. */
  jobType: string | null;
  applicationType: string | null;
  taskTypes: string[];
  /** The model ids or ARNs the job evaluates. */
  modelIdentifiers: string[];
  /** Set for "LLM as a judge" jobs. */
  evaluatorModelIdentifiers: string[];
  createdAt: string | null;
}

export interface EvaluationModelDto {
  modelIdentifier: string;
  inferenceParams: string | null;
}

export interface EvaluationDatasetMetricsDto {
  taskType: string | null;
  datasetName: string;
  /** Set for a prompt dataset of your own; built-in datasets have none. */
  datasetS3Uri: string | null;
  metricNames: string[];
}

export interface EvaluationJobDto {
  arn: string;
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  jobType: string | null;
  applicationType: string | null;
  roleArn: string | null;
  createdAt: string | null;
  lastModifiedAt: string | null;
  failureMessages: string[];
  models: EvaluationModelDto[];
  datasetMetricConfigs: EvaluationDatasetMetricsDto[];
  evaluatorModelIdentifiers: string[];
  outputS3Uri: string | null;
}

export interface CreateEvaluationJobInput {
  jobName: string;
  description?: string;
  modelIdentifier: string;
  taskType: EvaluationTaskTypeValue;
  datasetName: string;
  /** A prompt dataset of your own (.jsonl); omit it for a built-in dataset. */
  datasetS3Uri?: string;
  metricNames: string[];
  outputS3Uri: string;
  roleArn: string;
}

export interface DeletedEvaluationJobDto {
  arn: string;
  status: string | null;
}

export interface EvaluationJobDeleteErrorDto {
  arn: string;
  code: string | null;
  message: string | null;
}

export interface DeleteEvaluationJobsResultDto {
  deleted: DeletedEvaluationJobDto[];
  errors: EvaluationJobDeleteErrorDto[];
}

export function toEvaluationJobSummaryDto(summary: EvaluationSummary): EvaluationJobSummaryDto {
  const arn = summary.jobArn ?? '';
  const bedrockModels = summary.inferenceConfigSummary?.modelConfigSummary?.bedrockModelIdentifiers;
  return {
    arn,
    id: arnResourceId(arn),
    name: summary.jobName ?? '',
    status: summary.status ?? null,
    jobType: summary.jobType ?? null,
    applicationType: summary.applicationType ?? null,
    taskTypes: summary.evaluationTaskTypes ?? [],
    modelIdentifiers: bedrockModels?.length ? bedrockModels : (summary.modelIdentifiers ?? []),
    evaluatorModelIdentifiers: summary.evaluatorModelIdentifiers ?? [],
    createdAt: toIsoString(summary.creationTime),
  };
}

function toDatasetMetricsDto(config: EvaluationDatasetMetricConfig): EvaluationDatasetMetricsDto {
  return {
    taskType: config.taskType ?? null,
    datasetName: config.dataset?.name ?? '',
    datasetS3Uri: config.dataset?.datasetLocation?.s3Uri ?? null,
    metricNames: config.metricNames ?? [],
  };
}

export function toEvaluationJobDto(job: GetEvaluationJobResponse): EvaluationJobDto {
  const arn = job.jobArn ?? '';
  const automated = job.evaluationConfig?.automated;
  const human = job.evaluationConfig?.human;
  const datasetMetricConfigs = automated?.datasetMetricConfigs ?? human?.datasetMetricConfigs ?? [];
  const evaluatorModels = automated?.evaluatorModelConfig?.bedrockEvaluatorModels ?? [];
  return {
    arn,
    id: arnResourceId(arn),
    name: job.jobName ?? '',
    description: job.jobDescription || null,
    status: job.status ?? null,
    jobType: job.jobType ?? null,
    applicationType: job.applicationType ?? null,
    roleArn: job.roleArn ?? null,
    createdAt: toIsoString(job.creationTime),
    lastModifiedAt: toIsoString(job.lastModifiedTime),
    failureMessages: job.failureMessages ?? [],
    models: (job.inferenceConfig?.models ?? []).flatMap((model) =>
      model.bedrockModel
        ? [
            {
              modelIdentifier: model.bedrockModel.modelIdentifier ?? '',
              inferenceParams: model.bedrockModel.inferenceParams ?? null,
            },
          ]
        : [],
    ),
    datasetMetricConfigs: datasetMetricConfigs.map(toDatasetMetricsDto),
    evaluatorModelIdentifiers: evaluatorModels.flatMap((model) =>
      model.modelIdentifier ? [model.modelIdentifier] : [],
    ),
    outputS3Uri: job.outputDataConfig?.s3Uri ?? null,
  };
}

/** Model evaluations only (the console's Models tab), newest first. */
export async function listEvaluationJobs(
  context: BedrockContext,
): Promise<EvaluationJobSummaryDto[]> {
  const jobs: EvaluationJobSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.bedrock().send(
      new ListEvaluationJobsCommand({
        applicationTypeEquals: 'ModelEvaluation',
        sortBy: 'CreationTime',
        sortOrder: 'Descending',
        maxResults: LIST_PAGE_SIZE,
        nextToken,
      }),
    );
    jobs.push(...(response.jobSummaries ?? []).map(toEvaluationJobSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return jobs;
}

/** By ARN: the emulator refuses a bare job id (400). */
export async function getEvaluationJob(
  context: BedrockContext,
  arn: string,
): Promise<EvaluationJobDto> {
  const response = await context
    .bedrock()
    .send(new GetEvaluationJobCommand({ jobIdentifier: arn }));
  return toEvaluationJobDto(response);
}

/**
 * An automatic (programmatic) model evaluation with one dataset and its metrics. The role must
 * exist in IAM; the emulator checks the model and the built-in dataset only when the job runs.
 */
export async function createEvaluationJob(
  context: BedrockContext,
  input: CreateEvaluationJobInput,
): Promise<EvaluationJobDto> {
  const response = await context.bedrock().send(
    new CreateEvaluationJobCommand({
      jobName: input.jobName,
      jobDescription: input.description || undefined,
      roleArn: input.roleArn,
      applicationType: 'ModelEvaluation',
      evaluationConfig: {
        automated: {
          datasetMetricConfigs: [
            {
              taskType: input.taskType,
              dataset: {
                name: input.datasetName,
                datasetLocation: input.datasetS3Uri ? { s3Uri: input.datasetS3Uri } : undefined,
              },
              metricNames: input.metricNames,
            },
          ],
        },
      },
      inferenceConfig: { models: [{ bedrockModel: { modelIdentifier: input.modelIdentifier } }] },
      outputDataConfig: { s3Uri: input.outputS3Uri },
    }),
  );
  return getEvaluationJob(context, response.jobArn ?? '');
}

export async function stopEvaluationJob(context: BedrockContext, arn: string): Promise<void> {
  await context.bedrock().send(new StopEvaluationJobCommand({ jobIdentifier: arn }));
}

/**
 * Only finished jobs can be deleted: the emulator reports a running one in errors. The emulator
 * names deleted jobs by id, so each is matched back to the ARN it was asked for.
 */
export async function deleteEvaluationJobs(
  context: BedrockContext,
  arns: readonly string[],
): Promise<DeleteEvaluationJobsResultDto> {
  const response = await context
    .bedrock()
    .send(new BatchDeleteEvaluationJobCommand({ jobIdentifiers: [...arns] }));
  const arnFor = (identifier: string) =>
    arns.find((arn) => arn === identifier || arnResourceId(arn) === identifier) ?? identifier;
  return {
    deleted: (response.evaluationJobs ?? []).map((job) => ({
      arn: arnFor(job.jobIdentifier ?? ''),
      status: job.jobStatus ?? null,
    })),
    errors: (response.errors ?? []).map((error) => ({
      arn: arnFor(error.jobIdentifier ?? ''),
      code: error.code ?? null,
      message: error.message ?? null,
    })),
  };
}
