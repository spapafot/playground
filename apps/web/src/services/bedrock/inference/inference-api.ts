import { ApiError, request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { SaveTagsInput } from '../bedrock-types';
import type {
  BatchActionResult,
  BatchInferenceJob,
  CreateBatchInferenceJobInput,
  CreateInferenceProfileInput,
  CreatePromptRouterInput,
  InferenceProfile,
  InferenceProfileType,
  PromptRouter,
  PromptRouterType,
  ProvisionedThroughput,
  PurchaseProvisionedThroughputInput,
} from './inference-types';

const PROFILES_PATH = `${BEDROCK_API_PATH}/inference-profiles`;
const ROUTERS_PATH = `${BEDROCK_API_PATH}/prompt-routers`;
const JOBS_PATH = `${BEDROCK_API_PATH}/batch-inference-jobs`;
const THROUGHPUTS_PATH = `${BEDROCK_API_PATH}/provisioned-throughputs`;

export function profileApiPath(id: string): string {
  return `${PROFILES_PATH}/${encodeURIComponent(id)}`;
}

export function routerApiPath(arn: string): string {
  return `${ROUTERS_PATH}/${encodeURIComponent(arn)}`;
}

export function jobApiPath(id: string): string {
  return `${JOBS_PATH}/${encodeURIComponent(id)}`;
}

export function throughputApiPath(arn: string): string {
  return `${THROUGHPUTS_PATH}/${encodeURIComponent(arn)}`;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/** Runs one call per id; every id is attempted and the failures are reported one by one. */
async function forEachId(
  ids: readonly string[],
  action: (id: string) => Promise<void>,
): Promise<BatchActionResult> {
  const results = await Promise.allSettled(ids.map(action));
  const result: BatchActionResult = { succeeded: [], failures: [] };
  results.forEach((outcome, index) => {
    const id = ids[index] ?? '';
    if (outcome.status === 'fulfilled') result.succeeded.push(id);
    else result.failures.push({ id, error: toApiError(outcome.reason) });
  });
  return result;
}

export async function listInferenceProfiles(
  type: InferenceProfileType,
): Promise<InferenceProfile[]> {
  const body = await request<{ inferenceProfiles: InferenceProfile[] }>(
    `${PROFILES_PATH}?type=${type}`,
  );
  return body.inferenceProfiles;
}

export async function getInferenceProfile(id: string): Promise<InferenceProfile> {
  const body = await request<{ inferenceProfile: InferenceProfile }>(profileApiPath(id));
  return body.inferenceProfile;
}

export async function createInferenceProfile(
  input: CreateInferenceProfileInput,
): Promise<InferenceProfile> {
  const body = await request<{ inferenceProfile: InferenceProfile }>(PROFILES_PATH, {
    method: 'POST',
    body: input,
  });
  return body.inferenceProfile;
}

export function deleteInferenceProfiles(ids: readonly string[]): Promise<BatchActionResult> {
  return forEachId(ids, (id) => request<void>(profileApiPath(id), { method: 'DELETE' }));
}

export async function getInferenceProfileTags(id: string): Promise<Record<string, string>> {
  const body = await request<{ tags: Record<string, string> }>(`${profileApiPath(id)}/tags`);
  return body.tags;
}

export function setInferenceProfileTags(id: string, input: SaveTagsInput): Promise<void> {
  return request<void>(`${profileApiPath(id)}/tags`, { method: 'PUT', body: input });
}

export async function listPromptRouters(type: PromptRouterType): Promise<PromptRouter[]> {
  const body = await request<{ promptRouters: PromptRouter[] }>(`${ROUTERS_PATH}?type=${type}`);
  return body.promptRouters;
}

export async function getPromptRouter(arn: string): Promise<PromptRouter> {
  const body = await request<{ promptRouter: PromptRouter }>(routerApiPath(arn));
  return body.promptRouter;
}

export async function createPromptRouter(input: CreatePromptRouterInput): Promise<PromptRouter> {
  const body = await request<{ promptRouter: PromptRouter }>(ROUTERS_PATH, {
    method: 'POST',
    body: input,
  });
  return body.promptRouter;
}

export function deletePromptRouters(arns: readonly string[]): Promise<BatchActionResult> {
  return forEachId(arns, (arn) => request<void>(routerApiPath(arn), { method: 'DELETE' }));
}

export async function listBatchInferenceJobs(): Promise<BatchInferenceJob[]> {
  return (await request<{ jobs: BatchInferenceJob[] }>(JOBS_PATH)).jobs;
}

export async function getBatchInferenceJob(id: string): Promise<BatchInferenceJob> {
  return (await request<{ job: BatchInferenceJob }>(jobApiPath(id))).job;
}

export async function createBatchInferenceJob(
  input: CreateBatchInferenceJobInput,
): Promise<BatchInferenceJob> {
  const body = await request<{ job: BatchInferenceJob }>(JOBS_PATH, {
    method: 'POST',
    body: input,
  });
  return body.job;
}

export function stopBatchInferenceJobs(ids: readonly string[]): Promise<BatchActionResult> {
  return forEachId(ids, (id) => request<void>(`${jobApiPath(id)}/stop`, { method: 'POST' }));
}

export async function listProvisionedThroughputs(): Promise<ProvisionedThroughput[]> {
  const body = await request<{ provisionedThroughputs: ProvisionedThroughput[] }>(THROUGHPUTS_PATH);
  return body.provisionedThroughputs;
}

export async function getProvisionedThroughput(arn: string): Promise<ProvisionedThroughput> {
  const body = await request<{ provisionedThroughput: ProvisionedThroughput }>(
    throughputApiPath(arn),
  );
  return body.provisionedThroughput;
}

export async function purchaseProvisionedThroughput(
  input: PurchaseProvisionedThroughputInput,
): Promise<ProvisionedThroughput> {
  const body = await request<{ provisionedThroughput: ProvisionedThroughput }>(THROUGHPUTS_PATH, {
    method: 'POST',
    body: input,
  });
  return body.provisionedThroughput;
}

export function deleteProvisionedThroughput(arn: string): Promise<void> {
  return request<void>(throughputApiPath(arn), { method: 'DELETE' });
}

export async function getProvisionedThroughputTags(arn: string): Promise<Record<string, string>> {
  return (await request<{ tags: Record<string, string> }>(`${throughputApiPath(arn)}/tags`)).tags;
}

export function setProvisionedThroughputTags(arn: string, input: SaveTagsInput): Promise<void> {
  return request<void>(`${throughputApiPath(arn)}/tags`, { method: 'PUT', body: input });
}
