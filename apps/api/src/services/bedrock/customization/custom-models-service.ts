import {
  type CustomModelSummary,
  CreateModelCustomizationJobCommand,
  DeleteCustomModelCommand,
  GetCustomModelCommand,
  type GetCustomModelResponse,
  GetModelCustomizationJobCommand,
  type GetModelCustomizationJobResponse,
  ListCustomModelsCommand,
  ListModelCustomizationJobsCommand,
  type ModelCustomizationJobSummary,
  StopModelCustomizationJobCommand,
  type ValidationDataConfig,
} from '@aws-sdk/client-bedrock';
import { readBack } from '../../shared/read-back.js';
import type { BedrockContext } from '../bedrock-context.js';
import {
  type DistillationDto,
  type InvocationLogsDto,
  type InvocationLogsInput,
  toDistillationDto,
  toInvocationLogsConfig,
  toInvocationLogsDto,
} from './distillation.js';

const FOUNDATION_MODEL_MARKER = ':foundation-model/';
const CUSTOM_MODEL_MARKER = ':custom-model/';
const COPY_JOB_MARKER = ':model-copy-job/';

export interface CustomModelSummaryDto {
  arn: string;
  name: string;
  /** Active, Creating or Failed. */
  status: string | null;
  baseModelArn: string | null;
  /** The model id of the base model ARN, to look its name up in the catalog. */
  baseModelId: string | null;
  /** The custom model this one is a copy of. */
  copiedFromArn: string | null;
  customizationType: string | null;
  creationTime: string | null;
}

export interface CustomModelDto extends CustomModelSummaryDto {
  /** The customization job; null for a copy, which a copy job made. */
  jobArn: string | null;
  jobName: string | null;
  hyperParameters: Record<string, string>;
  trainingDataS3Uri: string | null;
  /** Set for a distillation job that reads invocation logs. */
  invocationLogs: InvocationLogsDto | null;
  /** Set for a distillation job. */
  distillation: DistillationDto | null;
  validationDataS3Uris: string[];
  outputDataS3Uri: string | null;
  kmsKeyArn: string | null;
  failureMessage: string | null;
}

export interface CustomizationJobSummaryDto {
  arn: string;
  name: string;
  status: string | null;
  customizationType: string | null;
  baseModelArn: string | null;
  baseModelId: string | null;
  customModelArn: string | null;
  customModelName: string | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
  endTime: string | null;
}

/** Where a job reaches S3 from, when it runs inside a VPC. */
export interface JobVpcDto {
  subnetIds: string[];
  securityGroupIds: string[];
}

export interface CustomizationJobDto extends CustomizationJobSummaryDto {
  roleArn: string | null;
  failureMessage: string | null;
  hyperParameters: Record<string, string>;
  trainingDataS3Uri: string | null;
  /** Set for a distillation job that reads invocation logs. */
  invocationLogs: InvocationLogsDto | null;
  /** Set for a distillation job. */
  distillation: DistillationDto | null;
  validationDataS3Uris: string[];
  outputDataS3Uri: string | null;
  kmsKeyArn: string | null;
  vpc: JobVpcDto | null;
}

/** What the jobs of both customization types take. */
interface CommonJobInput {
  jobName: string;
  customModelName: string;
  /** A foundation model id or ARN: the model that is trained. */
  baseModelIdentifier: string;
  roleArn: string;
  outputDataS3Uri: string;
  /** The key of the custom model; without one an AWS owned key encrypts it. */
  kmsKeyArn?: string;
  vpc?: JobVpcDto;
}

interface FineTuningJobInput extends CommonJobInput {
  customizationType: 'FINE_TUNING';
  trainingDataS3Uri: string;
  validationDataS3Uri?: string;
  hyperParameters: Record<string, string>;
}

interface DistillationJobInput extends CommonJobInput {
  customizationType: 'DISTILLATION';
  teacherModelIdentifier: string;
  maxResponseLength: number;
  /** A dataset in S3 or invocation logs. */
  trainingData: { s3Uri: string } | { invocationLogs: InvocationLogsInput };
}

export type CreateCustomizationJobInput = FineTuningJobInput | DistillationJobInput;

export function toIsoString(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

/**
 * "amazon.nova-micro-v1:0" for arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-micro-v1:0.
 * The base model of a copy is a custom model, whose ARN names the foundation model before its id.
 */
export function baseModelIdOf(baseModelArn: string | undefined): string | null {
  if (!baseModelArn) return null;
  const [, foundationModelId] = baseModelArn.split(FOUNDATION_MODEL_MARKER);
  if (foundationModelId) return foundationModelId;
  const [, customModel] = baseModelArn.split(CUSTOM_MODEL_MARKER);
  return customModel?.split('/')[0] ?? baseModelArn;
}

function copiedFromArnOf(baseModelArn: string | undefined): string | null {
  return baseModelArn?.includes(CUSTOM_MODEL_MARKER) ? baseModelArn : null;
}

function validationUris(config: ValidationDataConfig | undefined): string[] {
  return (config?.validators ?? []).flatMap((validator) =>
    validator.s3Uri ? [validator.s3Uri] : [],
  );
}

export function toCustomModelSummaryDto(model: CustomModelSummary): CustomModelSummaryDto {
  return {
    arn: model.modelArn ?? '',
    name: model.modelName ?? '',
    status: model.modelStatus ?? null,
    baseModelArn: model.baseModelArn ?? null,
    baseModelId: baseModelIdOf(model.baseModelArn),
    copiedFromArn: copiedFromArnOf(model.baseModelArn),
    customizationType: model.customizationType ?? null,
    creationTime: toIsoString(model.creationTime),
  };
}

export function toCustomModelDto(model: GetCustomModelResponse): CustomModelDto {
  return {
    arn: model.modelArn ?? '',
    name: model.modelName ?? '',
    status: model.modelStatus ?? null,
    baseModelArn: model.baseModelArn ?? null,
    baseModelId: baseModelIdOf(model.baseModelArn),
    copiedFromArn: copiedFromArnOf(model.baseModelArn),
    customizationType: model.customizationType ?? null,
    creationTime: toIsoString(model.creationTime),
    jobArn: model.jobArn && !model.jobArn.includes(COPY_JOB_MARKER) ? model.jobArn : null,
    jobName: model.jobName ?? null,
    hyperParameters: model.hyperParameters ?? {},
    trainingDataS3Uri: model.trainingDataConfig?.s3Uri ?? null,
    invocationLogs: toInvocationLogsDto(model.trainingDataConfig),
    distillation: toDistillationDto(model.customizationConfig),
    validationDataS3Uris: validationUris(model.validationDataConfig),
    outputDataS3Uri: model.outputDataConfig?.s3Uri ?? null,
    kmsKeyArn: model.modelKmsKeyArn ?? null,
    failureMessage: model.failureMessage ?? null,
  };
}

export function toCustomizationJobSummaryDto(
  job: ModelCustomizationJobSummary,
): CustomizationJobSummaryDto {
  return {
    arn: job.jobArn ?? '',
    name: job.jobName ?? '',
    status: job.status ?? null,
    customizationType: job.customizationType ?? null,
    baseModelArn: job.baseModelArn ?? null,
    baseModelId: baseModelIdOf(job.baseModelArn),
    customModelArn: job.customModelArn ?? null,
    customModelName: job.customModelName ?? null,
    creationTime: toIsoString(job.creationTime),
    lastModifiedTime: toIsoString(job.lastModifiedTime),
    endTime: toIsoString(job.endTime),
  };
}

export function toCustomizationJobDto(job: GetModelCustomizationJobResponse): CustomizationJobDto {
  return {
    arn: job.jobArn ?? '',
    name: job.jobName ?? '',
    status: job.status ?? null,
    customizationType: job.customizationType ?? null,
    baseModelArn: job.baseModelArn ?? null,
    baseModelId: baseModelIdOf(job.baseModelArn),
    customModelArn: job.outputModelArn ?? null,
    customModelName: job.outputModelName ?? null,
    creationTime: toIsoString(job.creationTime),
    lastModifiedTime: toIsoString(job.lastModifiedTime),
    endTime: toIsoString(job.endTime),
    roleArn: job.roleArn ?? null,
    failureMessage: job.failureMessage ?? null,
    hyperParameters: job.hyperParameters ?? {},
    trainingDataS3Uri: job.trainingDataConfig?.s3Uri ?? null,
    invocationLogs: toInvocationLogsDto(job.trainingDataConfig),
    distillation: toDistillationDto(job.customizationConfig),
    validationDataS3Uris: validationUris(job.validationDataConfig),
    outputDataS3Uri: job.outputDataConfig?.s3Uri ?? null,
    kmsKeyArn: job.outputModelKmsKeyArn ?? null,
    vpc: job.vpcConfig
      ? {
          subnetIds: job.vpcConfig.subnetIds ?? [],
          securityGroupIds: job.vpcConfig.securityGroupIds ?? [],
        }
      : null,
  };
}

/** Newest first, as the console lists them. */
export async function listCustomModels(context: BedrockContext): Promise<CustomModelSummaryDto[]> {
  const models: CustomModelSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.bedrock().send(
      new ListCustomModelsCommand({
        sortBy: 'CreationTime',
        sortOrder: 'Descending',
        nextToken,
      }),
    );
    models.push(...(response.modelSummaries ?? []).map(toCustomModelSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return models;
}

/** By model ARN or name. */
export async function getCustomModel(
  context: BedrockContext,
  identifier: string,
): Promise<CustomModelDto> {
  const response = await context
    .bedrock()
    .send(new GetCustomModelCommand({ modelIdentifier: identifier }));
  return toCustomModelDto(response);
}

export async function deleteCustomModel(
  context: BedrockContext,
  identifier: string,
): Promise<void> {
  await context.bedrock().send(new DeleteCustomModelCommand({ modelIdentifier: identifier }));
}

/** Newest first, as the console lists them. */
export async function listCustomizationJobs(
  context: BedrockContext,
): Promise<CustomizationJobSummaryDto[]> {
  const jobs: CustomizationJobSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.bedrock().send(
      new ListModelCustomizationJobsCommand({
        sortBy: 'CreationTime',
        sortOrder: 'Descending',
        nextToken,
      }),
    );
    jobs.push(...(response.modelCustomizationJobSummaries ?? []).map(toCustomizationJobSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return jobs;
}

/** By job ARN or name. */
export async function getCustomizationJob(
  context: BedrockContext,
  identifier: string,
): Promise<CustomizationJobDto> {
  const response = await context
    .bedrock()
    .send(new GetModelCustomizationJobCommand({ jobIdentifier: identifier }));
  return toCustomizationJobDto(response);
}

function toTypeSpecificInput(input: CreateCustomizationJobInput) {
  if (input.customizationType === 'FINE_TUNING') {
    return {
      trainingDataConfig: { s3Uri: input.trainingDataS3Uri },
      validationDataConfig: input.validationDataS3Uri
        ? { validators: [{ s3Uri: input.validationDataS3Uri }] }
        : undefined,
      hyperParameters: input.hyperParameters,
    };
  }
  return {
    trainingDataConfig:
      'invocationLogs' in input.trainingData
        ? toInvocationLogsConfig(input.trainingData.invocationLogs)
        : input.trainingData,
    customizationConfig: {
      distillationConfig: {
        teacherModelConfig: {
          teacherModelIdentifier: input.teacherModelIdentifier,
          maxResponseLengthForInference: input.maxResponseLength,
        },
      },
    },
  };
}

/**
 * The role must exist in IAM. Tags are not sent: the emulator accepts them but answers 404 to
 * ListTagsForResource for custom models and jobs, so they can never be read.
 */
export async function createCustomizationJob(
  context: BedrockContext,
  input: CreateCustomizationJobInput,
): Promise<CustomizationJobDto> {
  const response = await context.bedrock().send(
    new CreateModelCustomizationJobCommand({
      jobName: input.jobName,
      customModelName: input.customModelName,
      roleArn: input.roleArn,
      baseModelIdentifier: input.baseModelIdentifier,
      customizationType: input.customizationType,
      outputDataConfig: { s3Uri: input.outputDataS3Uri },
      customModelKmsKeyId: input.kmsKeyArn,
      vpcConfig: input.vpc,
      ...toTypeSpecificInput(input),
    }),
  );
  return readBack('The customization job was created', () =>
    getCustomizationJob(context, response.jobArn ?? input.jobName),
  );
}

export async function stopCustomizationJob(
  context: BedrockContext,
  identifier: string,
): Promise<void> {
  await context.bedrock().send(new StopModelCustomizationJobCommand({ jobIdentifier: identifier }));
}
