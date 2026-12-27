import {
  CreateModelCopyJobCommand,
  GetModelCopyJobCommand,
  type GetModelCopyJobResponse,
  type ModelCopyJobSummary,
  paginateListModelCopyJobs,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';

export interface ModelCopyJobDto {
  arn: string;
  /** InProgress, Completed or Failed. */
  status: string | null;
  sourceModelArn: string | null;
  sourceModelName: string | null;
  /** Set from the start; the model exists once the job has completed. */
  targetModelArn: string | null;
  targetModelName: string | null;
  failureMessage: string | null;
  creationTime: string | null;
}

export interface CopyModelInput {
  targetModelName: string;
  kmsKeyArn?: string;
}

export function toModelCopyJobDto(
  job: ModelCopyJobSummary | GetModelCopyJobResponse,
): ModelCopyJobDto {
  return {
    arn: job.jobArn ?? '',
    status: job.status ?? null,
    sourceModelArn: job.sourceModelArn ?? null,
    sourceModelName: job.sourceModelName ?? null,
    targetModelArn: job.targetModelArn ?? null,
    targetModelName: job.targetModelName ?? null,
    failureMessage: job.failureMessage ?? null,
    creationTime: job.creationTime?.toISOString() ?? null,
  };
}

/** Every copy job of the account; Bedrock has no operation to delete one. */
export async function listModelCopyJobs(context: BedrockContext): Promise<ModelCopyJobDto[]> {
  const jobs: ModelCopyJobDto[] = [];
  for await (const page of paginateListModelCopyJobs({ client: context.bedrock() }, {})) {
    jobs.push(...(page.modelCopyJobSummaries ?? []).map(toModelCopyJobDto));
  }
  return jobs;
}

/** The copy stays in this Region: Playground has only one. */
export async function copyCustomModel(
  context: BedrockContext,
  sourceModelArn: string,
  input: CopyModelInput,
): Promise<ModelCopyJobDto> {
  const { jobArn } = await context.bedrock().send(
    new CreateModelCopyJobCommand({
      sourceModelArn,
      targetModelName: input.targetModelName,
      modelKmsKeyId: input.kmsKeyArn,
    }),
  );
  return toModelCopyJobDto(await context.bedrock().send(new GetModelCopyJobCommand({ jobArn })));
}
