import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type {
  CopyModelInput,
  CreateCustomizationJobInput,
  CustomizationJob,
  CustomizationJobSummary,
  CustomModel,
  CustomModelSummary,
  DataRetention,
  DataRetentionMode,
  InvocationLogging,
  LogGroup,
  ModelCopyJob,
  SaveInvocationLoggingInput,
} from './customization-types';

const MODELS_PATH = `${BEDROCK_API_PATH}/custom-models`;
const JOBS_PATH = `${BEDROCK_API_PATH}/customization-jobs`;
const DATA_RETENTION_PATH = `${BEDROCK_API_PATH}/data-retention`;
const LOGGING_PATH = `${BEDROCK_API_PATH}/invocation-logging`;

export function customModelApiPath(arn: string): string {
  return `${MODELS_PATH}/${encodeURIComponent(arn)}`;
}

export function customizationJobApiPath(arn: string): string {
  return `${JOBS_PATH}/${encodeURIComponent(arn)}`;
}

export async function listCustomModels(): Promise<CustomModelSummary[]> {
  return (await request<{ customModels: CustomModelSummary[] }>(MODELS_PATH)).customModels;
}

export async function getCustomModel(arn: string): Promise<CustomModel> {
  return (await request<{ customModel: CustomModel }>(customModelApiPath(arn))).customModel;
}

export function deleteCustomModel(arn: string): Promise<void> {
  return request<void>(customModelApiPath(arn), { method: 'DELETE' });
}

export async function listModelCopyJobs(): Promise<ModelCopyJob[]> {
  const path = `${BEDROCK_API_PATH}/model-copy-jobs`;
  return (await request<{ copyJobs: ModelCopyJob[] }>(path)).copyJobs;
}

export async function copyCustomModel(arn: string, input: CopyModelInput): Promise<ModelCopyJob> {
  const path = `${customModelApiPath(arn)}/copy`;
  return (await request<{ copyJob: ModelCopyJob }>(path, { method: 'POST', body: input })).copyJob;
}

export async function listCustomizationJobs(): Promise<CustomizationJobSummary[]> {
  return (await request<{ jobs: CustomizationJobSummary[] }>(JOBS_PATH)).jobs;
}

export async function getCustomizationJob(arn: string): Promise<CustomizationJob> {
  return (await request<{ job: CustomizationJob }>(customizationJobApiPath(arn))).job;
}

export async function createCustomizationJob(
  input: CreateCustomizationJobInput,
): Promise<CustomizationJob> {
  const body = await request<{ job: CustomizationJob }>(JOBS_PATH, { method: 'POST', body: input });
  return body.job;
}

export function stopCustomizationJob(arn: string): Promise<void> {
  return request<void>(`${customizationJobApiPath(arn)}/stop`, { method: 'POST' });
}

/** Null while logging is off. */
export async function getInvocationLogging(): Promise<InvocationLogging | null> {
  return (await request<{ loggingConfig: InvocationLogging | null }>(LOGGING_PATH)).loggingConfig;
}

export function saveInvocationLogging(input: SaveInvocationLoggingInput): Promise<void> {
  return request<void>(LOGGING_PATH, { method: 'PUT', body: input });
}

export function deleteInvocationLogging(): Promise<void> {
  return request<void>(LOGGING_PATH, { method: 'DELETE' });
}

export async function getDataRetention(): Promise<DataRetention> {
  return (await request<{ dataRetention: DataRetention }>(DATA_RETENTION_PATH)).dataRetention;
}

export function saveDataRetention(mode: DataRetentionMode): Promise<void> {
  return request<void>(DATA_RETENTION_PATH, { method: 'PUT', body: { mode } });
}

export async function listLogGroups(): Promise<LogGroup[]> {
  return (await request<{ logGroups: LogGroup[] }>(`${LOGGING_PATH}/log-groups`)).logGroups;
}
