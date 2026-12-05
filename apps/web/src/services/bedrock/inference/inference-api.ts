import { ApiError, request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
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
} from './inference-types';

const PROFILES_PATH = `${BEDROCK_API_PATH}/inference-profiles`;
const ROUTERS_PATH = `${BEDROCK_API_PATH}/prompt-routers`;
const JOBS_PATH = `${BEDROCK_API_PATH}/batch-inference-jobs`;

export function profileApiPath(id: string): string {
  return `${PROFILES_PATH}/${encodeURIComponent(id)}`;
}

export function routerApiPath(arn: string): string {
  return `${ROUTERS_PATH}/${encodeURIComponent(arn)}`;
}

export function jobApiPath(id: string): string {
  return `${JOBS_PATH}/${encodeURIComponent(id)}`;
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

/** Replaces the whole tag set; an empty object removes every tag. */
export function setInferenceProfileTags(id: string, tags: Record<string, string>): Promise<void> {
  return request<void>(`${profileApiPath(id)}/tags`, { method: 'PUT', body: { tags } });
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
