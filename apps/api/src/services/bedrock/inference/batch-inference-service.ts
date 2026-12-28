import {
  CreateModelInvocationJobCommand,
  GetModelInvocationJobCommand,
  type GetModelInvocationJobResponse,
  ListModelInvocationJobsCommand,
  type ModelInvocationJobSummary,
  StopModelInvocationJobCommand,
} from '@aws-sdk/client-bedrock';
import { readBack } from '../../shared/read-back.js';
import type { BedrockContext } from '../bedrock-context.js';
import { parseBedrockArn, toIsoString } from './inference-format.js';

export const MODEL_INVOCATION_TYPES = ['InvokeModel', 'Converse'] as const;
export type ModelInvocationTypeValue = (typeof MODEL_INVOCATION_TYPES)[number];

export interface BatchInferenceRecordCounts {
  total: number;
  processed: number;
  success: number;
  error: number;
}

export interface BatchInferenceJobDto {
  arn: string;
  /** The last segment of the ARN. Bedrock reads a job by it too, but stops one by its ARN only. */
  id: string;
  name: string;
  modelId: string;
  roleArn: string | null;
  status: string | null;
  message: string | null;
  invocationType: string | null;
  inputS3Uri: string | null;
  inputFormat: string | null;
  outputS3Uri: string | null;
  submitTime: string | null;
  lastModifiedTime: string | null;
  endTime: string | null;
  timeoutHours: number | null;
  expirationTime: string | null;
  /** Set once the job has read its input. */
  records: BatchInferenceRecordCounts | null;
}

export interface CreateBatchInferenceJobInput {
  jobName: string;
  modelId: string;
  invocationType: ModelInvocationTypeValue;
  inputS3Uri: string;
  outputS3Uri: string;
  roleArn: string;
  timeoutHours?: number;
}

type BatchInferenceJobShape = ModelInvocationJobSummary | GetModelInvocationJobResponse;

function recordCounts(job: BatchInferenceJobShape): BatchInferenceRecordCounts | null {
  if (job.totalRecordCount === undefined) return null;
  return {
    total: job.totalRecordCount,
    processed: job.processedRecordCount ?? 0,
    success: job.successRecordCount ?? 0,
    error: job.errorRecordCount ?? 0,
  };
}

export function toBatchInferenceJobDto(job: BatchInferenceJobShape): BatchInferenceJobDto {
  const arn = job.jobArn ?? '';
  return {
    arn,
    id: parseBedrockArn(arn).resourceId || arn,
    name: job.jobName ?? '',
    modelId: job.modelId ?? '',
    roleArn: job.roleArn ?? null,
    status: job.status ?? null,
    message: job.message ?? null,
    invocationType: job.modelInvocationType ?? null,
    inputS3Uri: job.inputDataConfig?.s3InputDataConfig?.s3Uri ?? null,
    inputFormat: job.inputDataConfig?.s3InputDataConfig?.s3InputFormat ?? null,
    outputS3Uri: job.outputDataConfig?.s3OutputDataConfig?.s3Uri ?? null,
    submitTime: toIsoString(job.submitTime),
    lastModifiedTime: toIsoString(job.lastModifiedTime),
    endTime: toIsoString(job.endTime),
    timeoutHours: job.timeoutDurationInHours ?? null,
    expirationTime: toIsoString(job.jobExpirationTime),
    records: recordCounts(job),
  };
}

/** Newest first, as the console lists them. */
export async function listBatchInferenceJobs(
  context: BedrockContext,
): Promise<BatchInferenceJobDto[]> {
  const jobs: BatchInferenceJobDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.bedrock().send(
      new ListModelInvocationJobsCommand({
        sortBy: 'CreationTime',
        sortOrder: 'Descending',
        nextToken,
      }),
    );
    jobs.push(...(response.invocationJobSummaries ?? []).map(toBatchInferenceJobDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return jobs;
}

/** By job ARN or id; the emulator refuses a job name (400). */
export async function getBatchInferenceJob(
  context: BedrockContext,
  identifier: string,
): Promise<BatchInferenceJobDto> {
  const response = await context
    .bedrock()
    .send(new GetModelInvocationJobCommand({ jobIdentifier: identifier }));
  return toBatchInferenceJobDto(response);
}

/**
 * Bedrock refuses a role that does not exist in IAM.
 * Tags are not sent: they are accepted but can never be read back.
 */
export async function createBatchInferenceJob(
  context: BedrockContext,
  input: CreateBatchInferenceJobInput,
): Promise<BatchInferenceJobDto> {
  const response = await context.bedrock().send(
    new CreateModelInvocationJobCommand({
      jobName: input.jobName,
      modelId: input.modelId,
      modelInvocationType: input.invocationType,
      roleArn: input.roleArn,
      inputDataConfig: { s3InputDataConfig: { s3Uri: input.inputS3Uri } },
      outputDataConfig: { s3OutputDataConfig: { s3Uri: input.outputS3Uri } },
      timeoutDurationInHours: input.timeoutHours,
    }),
  );
  return readBack('The batch inference job was created', () =>
    getBatchInferenceJob(context, response.jobArn ?? ''),
  );
}

/** Reads the job first: newer emulators stop a job by its ARN only, and answer its id with 400. */
export async function stopBatchInferenceJob(
  context: BedrockContext,
  identifier: string,
): Promise<void> {
  const { arn } = await getBatchInferenceJob(context, identifier);
  await context.bedrock().send(new StopModelInvocationJobCommand({ jobIdentifier: arn }));
}
