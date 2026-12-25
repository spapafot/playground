import {
  type ApplicationType,
  type AutomatedEvaluationConfig,
  BatchDeleteEvaluationJobCommand,
  CreateEvaluationJobCommand,
  type EvaluationDatasetMetricConfig,
  type EvaluationInferenceConfig,
  type EvaluationSummary,
  GetEvaluationJobCommand,
  type GetEvaluationJobResponse,
  ListEvaluationJobsCommand,
  StopEvaluationJobCommand,
} from '@aws-sdk/client-bedrock';
import { readBack } from '../../shared/read-back.js';
import type { BedrockContext } from '../bedrock-context.js';
import {
  getResourceTags,
  saveResourceTags,
  type SaveTagsInput,
  type TagMap,
  toBedrockTags,
} from '../shared/bedrock-tags.js';
import { toVectorSearchConfiguration } from '../shared/retrieval-settings.js';
import { arnResourceId, toIsoString } from './build-assess-format.js';
import type { CreateEvaluationJobInput, EvaluationSource } from './evaluation-schemas.js';
import { toKnowledgeBaseSourceDto, type KnowledgeBaseSourceDto } from './evaluation-source.js';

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
  applicationType: string;
  taskTypes: string[];
  /** The model ids or ARNs the job evaluates. */
  modelIdentifiers: string[];
  knowledgeBaseIds: string[];
  /** The names given to responses that were brought along with the dataset. */
  ownResponsesNames: string[];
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

export interface CustomMetricDto {
  name: string;
  instructions: string;
  ratingScale: { definition: string; value: string | number }[];
}

export interface EvaluationJobDto {
  arn: string;
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  jobType: string | null;
  applicationType: string;
  roleArn: string | null;
  createdAt: string | null;
  lastModifiedAt: string | null;
  failureMessages: string[];
  models: EvaluationModelDto[];
  knowledgeBase: KnowledgeBaseSourceDto | null;
  /** The name given to responses that were brought along with the dataset. */
  ownResponsesName: string | null;
  datasetMetricConfigs: EvaluationDatasetMetricsDto[];
  evaluatorModelIdentifiers: string[];
  customMetrics: CustomMetricDto[];
  customMetricsEvaluatorModelIdentifier: string | null;
  outputS3Uri: string | null;
  kmsKeyArn: string | null;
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

/**
 * AWS leaves the type out when the request that made the job did (it is optional there). What the
 * job evaluates says it then.
 */
function applicationTypeOf(
  type: ApplicationType | undefined,
  ragSources: readonly unknown[] | undefined,
): ApplicationType {
  return type ?? (ragSources?.length ? 'RagEvaluation' : 'ModelEvaluation');
}

export function toEvaluationJobSummaryDto(summary: EvaluationSummary): EvaluationJobSummaryDto {
  const arn = summary.jobArn ?? '';
  const { modelConfigSummary, ragConfigSummary } = summary.inferenceConfigSummary ?? {};
  const bedrockModels = modelConfigSummary?.bedrockModelIdentifiers;
  const knowledgeBaseIds = ragConfigSummary?.bedrockKnowledgeBaseIdentifiers ?? [];
  const ownRagNames = ragConfigSummary?.precomputedRagSourceIdentifiers ?? [];
  return {
    arn,
    id: arnResourceId(arn),
    name: summary.jobName ?? '',
    status: summary.status ?? null,
    jobType: summary.jobType ?? null,
    applicationType: applicationTypeOf(summary.applicationType, [
      ...knowledgeBaseIds,
      ...ownRagNames,
    ]),
    taskTypes: summary.evaluationTaskTypes ?? [],
    modelIdentifiers: bedrockModels?.length ? bedrockModels : (summary.modelIdentifiers ?? []),
    knowledgeBaseIds,
    ownResponsesNames: [
      ...(modelConfigSummary?.precomputedInferenceSourceIdentifiers ?? []),
      ...ownRagNames,
    ],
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

function toCustomMetricDtos(config: AutomatedEvaluationConfig | undefined): CustomMetricDto[] {
  return (config?.customMetricConfig?.customMetrics ?? []).flatMap(
    ({ customMetricDefinition: metric }) =>
      metric
        ? [
            {
              name: metric.name ?? '',
              instructions: metric.instructions ?? '',
              ratingScale: (metric.ratingScale ?? []).map(({ definition, value }) => ({
                definition: definition ?? '',
                value: value?.floatValue ?? value?.stringValue ?? '',
              })),
            },
          ]
        : [],
  );
}

/** The name of the responses that came with the dataset, of a model or of a RAG system. */
function ownResponsesNameOf(config: EvaluationInferenceConfig | undefined): string | null {
  const model = config?.models?.find((candidate) => candidate.precomputedInferenceSource);
  const rag = config?.ragConfigs?.[0]?.precomputedRagSourceConfig;
  return (
    model?.precomputedInferenceSource?.inferenceSourceIdentifier ??
    rag?.retrieveSourceConfig?.ragSourceIdentifier ??
    rag?.retrieveAndGenerateSourceConfig?.ragSourceIdentifier ??
    null
  );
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
    applicationType: applicationTypeOf(job.applicationType, job.inferenceConfig?.ragConfigs),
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
    knowledgeBase: toKnowledgeBaseSourceDto(
      job.inferenceConfig?.ragConfigs?.[0]?.knowledgeBaseConfig,
    ),
    ownResponsesName: ownResponsesNameOf(job.inferenceConfig),
    datasetMetricConfigs: datasetMetricConfigs.map(toDatasetMetricsDto),
    evaluatorModelIdentifiers: evaluatorModels.flatMap((model) =>
      model.modelIdentifier ? [model.modelIdentifier] : [],
    ),
    customMetrics: toCustomMetricDtos(automated),
    customMetricsEvaluatorModelIdentifier:
      automated?.customMetricConfig?.evaluatorModelConfig?.bedrockEvaluatorModels?.[0]
        ?.modelIdentifier ?? null,
    outputS3Uri: job.outputDataConfig?.s3Uri ?? null,
    kmsKeyArn: job.customerEncryptionKeyId ?? null,
  };
}

/**
 * The model evaluations or the RAG evaluations, as in the console's two tabs, newest first. The
 * service's own filter skips the jobs without a type, so all of them are read.
 */
export async function listEvaluationJobs(
  context: BedrockContext,
  applicationType: ApplicationType,
): Promise<EvaluationJobSummaryDto[]> {
  const jobs: EvaluationJobSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.bedrock().send(
      new ListEvaluationJobsCommand({
        sortBy: 'CreationTime',
        sortOrder: 'Descending',
        maxResults: LIST_PAGE_SIZE,
        nextToken,
      }),
    );
    jobs.push(...(response.jobSummaries ?? []).map(toEvaluationJobSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return jobs.filter((job) => job.applicationType === applicationType);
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

function toInferenceConfig(source: EvaluationSource): EvaluationInferenceConfig {
  switch (source.type) {
    case 'model':
      return { models: [{ bedrockModel: { modelIdentifier: source.modelIdentifier } }] };
    case 'ownModelResponses':
      return {
        models: [{ precomputedInferenceSource: { inferenceSourceIdentifier: source.name } }],
      };
    case 'ownRagResponses': {
      const config = { ragSourceIdentifier: source.name };
      return {
        ragConfigs: [
          {
            precomputedRagSourceConfig: source.retrievalOnly
              ? { retrieveSourceConfig: config }
              : { retrieveAndGenerateSourceConfig: config },
          },
        ],
      };
    }
    case 'knowledgeBase': {
      const { knowledgeBaseId, responseModelIdentifier, retrieval } = source;
      const vectorSearchConfiguration = toVectorSearchConfiguration(retrieval);
      return {
        ragConfigs: [
          {
            knowledgeBaseConfig: responseModelIdentifier
              ? {
                  retrieveAndGenerateConfig: {
                    type: 'KNOWLEDGE_BASE',
                    knowledgeBaseConfiguration: {
                      knowledgeBaseId,
                      modelArn: responseModelIdentifier,
                      retrievalConfiguration: { vectorSearchConfiguration },
                    },
                  },
                }
              : {
                  retrieveConfig: {
                    knowledgeBaseId,
                    knowledgeBaseRetrievalConfiguration: { vectorSearchConfiguration },
                  },
                },
          },
        ],
      };
    }
  }
}

function toAutomatedConfig(input: CreateEvaluationJobInput): AutomatedEvaluationConfig {
  const { evaluatorModelIdentifier, customMetrics } = input;
  return {
    datasetMetricConfigs: input.datasets.map(({ taskType, name, s3Uri, metricNames }) => ({
      taskType,
      dataset: { name, datasetLocation: s3Uri ? { s3Uri } : undefined },
      metricNames,
    })),
    evaluatorModelConfig: evaluatorModelIdentifier
      ? { bedrockEvaluatorModels: [{ modelIdentifier: evaluatorModelIdentifier }] }
      : undefined,
    customMetricConfig: customMetrics
      ? {
          customMetrics: customMetrics.metrics.map(({ name, instructions, ratingScale }) => ({
            customMetricDefinition: {
              name,
              instructions,
              ratingScale: ratingScale?.map(({ definition, value }) => ({
                definition,
                value: typeof value === 'number' ? { floatValue: value } : { stringValue: value },
              })),
            },
          })),
          evaluatorModelConfig: {
            bedrockEvaluatorModels: [{ modelIdentifier: customMetrics.evaluatorModelIdentifier }],
          },
        }
      : undefined,
  };
}

function isRagSource({ type }: EvaluationSource): boolean {
  return type === 'knowledgeBase' || type === 'ownRagResponses';
}

/**
 * An automatic evaluation of a model or a RAG system. The role must exist in IAM; the emulator
 * checks the model and a built-in dataset only when the job runs.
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
      customerEncryptionKeyId: input.kmsKeyArn,
      jobTags: input.tags ? toBedrockTags(input.tags) : undefined,
      applicationType: isRagSource(input.source) ? 'RagEvaluation' : 'ModelEvaluation',
      evaluationConfig: { automated: toAutomatedConfig(input) },
      inferenceConfig: toInferenceConfig(input.source),
      outputDataConfig: { s3Uri: input.outputS3Uri },
    }),
  );
  return readBack('The evaluation job was created', () =>
    getEvaluationJob(context, response.jobArn ?? ''),
  );
}

export function listEvaluationJobTags(context: BedrockContext, arn: string): Promise<TagMap> {
  return getResourceTags(context.bedrock(), arn);
}

export function saveEvaluationJobTags(
  context: BedrockContext,
  arn: string,
  input: SaveTagsInput,
): Promise<void> {
  return saveResourceTags(context.bedrock(), arn, input);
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
