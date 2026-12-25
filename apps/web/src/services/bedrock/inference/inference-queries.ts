import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import type { SaveTagsInput } from '../bedrock-types';
import {
  createBatchInferenceJob,
  createInferenceProfile,
  createPromptRouter,
  deleteInferenceProfiles,
  deletePromptRouters,
  getBatchInferenceJob,
  getInferenceProfile,
  getInferenceProfileTags,
  getPromptRouter,
  listBatchInferenceJobs,
  listInferenceProfiles,
  listPromptRouters,
  setInferenceProfileTags,
  stopBatchInferenceJobs,
} from './inference-api';
import { isJobRunning } from './inference-format';
import type {
  BatchInferenceJob,
  InferenceProfile,
  InferenceProfileType,
  PromptRouter,
  PromptRouterType,
} from './inference-types';

const PROFILES_KEY = bedrockKeys.area('inference-profiles');
const ROUTERS_KEY = bedrockKeys.area('prompt-routers');
const JOBS_KEY = bedrockKeys.area('batch-inference');
/** Jobs settle within seconds in the emulator. */
const RUNNING_JOB_REFRESH_MS = 3000;

export const inferenceKeys = {
  profiles: PROFILES_KEY,
  profileList: (type: InferenceProfileType) => [...PROFILES_KEY, 'list', type] as const,
  profile: (id: string) => bedrockKeys.resource('inference-profiles', id),
  profileTags: (id: string) => [...bedrockKeys.resource('inference-profiles', id), 'tags'] as const,
  routers: ROUTERS_KEY,
  routerList: (type: PromptRouterType) => [...ROUTERS_KEY, 'list', type] as const,
  router: (arn: string) => bedrockKeys.resource('prompt-routers', arn),
  jobs: JOBS_KEY,
  jobList: [...JOBS_KEY, 'list'] as const,
  job: (id: string) => bedrockKeys.resource('batch-inference', id),
};

export function useInferenceProfiles(
  type: InferenceProfileType,
): UseQueryResult<InferenceProfile[], ApiError> {
  return useQuery<InferenceProfile[], ApiError>({
    queryKey: inferenceKeys.profileList(type),
    queryFn: () => listInferenceProfiles(type),
  });
}

export function useInferenceProfile(id: string): UseQueryResult<InferenceProfile, ApiError> {
  return useQuery<InferenceProfile, ApiError>({
    queryKey: inferenceKeys.profile(id),
    queryFn: () => getInferenceProfile(id),
  });
}

export function useInferenceProfileTags(
  id: string,
  enabled: boolean,
): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: inferenceKeys.profileTags(id),
    queryFn: () => getInferenceProfileTags(id),
    enabled,
  });
}

export function useCreateInferenceProfile() {
  return useBedrockMutation(createInferenceProfile, () => [PROFILES_KEY]);
}

export function useDeleteInferenceProfiles() {
  return useBedrockMutation(
    deleteInferenceProfiles,
    () => [PROFILES_KEY],
    (ids) => ids.map((id) => inferenceKeys.profile(id)),
  );
}

export function useSetInferenceProfileTags(id: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => setInferenceProfileTags(id, input),
    () => [inferenceKeys.profileTags(id)],
  );
}

export function usePromptRouters(type: PromptRouterType): UseQueryResult<PromptRouter[], ApiError> {
  return useQuery<PromptRouter[], ApiError>({
    queryKey: inferenceKeys.routerList(type),
    queryFn: () => listPromptRouters(type),
  });
}

export function usePromptRouter(arn: string): UseQueryResult<PromptRouter, ApiError> {
  return useQuery<PromptRouter, ApiError>({
    queryKey: inferenceKeys.router(arn),
    queryFn: () => getPromptRouter(arn),
  });
}

export function useCreatePromptRouter() {
  return useBedrockMutation(createPromptRouter, () => [ROUTERS_KEY]);
}

export function useDeletePromptRouters() {
  return useBedrockMutation(
    deletePromptRouters,
    () => [ROUTERS_KEY],
    (arns) => arns.map((arn) => inferenceKeys.router(arn)),
  );
}

export function useBatchInferenceJobs(): UseQueryResult<BatchInferenceJob[], ApiError> {
  return useQuery<BatchInferenceJob[], ApiError>({
    queryKey: inferenceKeys.jobList,
    queryFn: listBatchInferenceJobs,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((job) => isJobRunning(job.status))
        ? RUNNING_JOB_REFRESH_MS
        : false,
  });
}

export function useBatchInferenceJob(id: string): UseQueryResult<BatchInferenceJob, ApiError> {
  return useQuery<BatchInferenceJob, ApiError>({
    queryKey: inferenceKeys.job(id),
    queryFn: () => getBatchInferenceJob(id),
    refetchInterval: (query) =>
      isJobRunning(query.state.data?.status ?? null) ? RUNNING_JOB_REFRESH_MS : false,
  });
}

/** A new role shows up in the service role picker of every Bedrock form. */
export function useCreateBatchInferenceJob() {
  return useBedrockMutation(createBatchInferenceJob, () => [JOBS_KEY, bedrockKeys.serviceRoles]);
}

export function useStopBatchInferenceJobs() {
  return useBedrockMutation(stopBatchInferenceJobs, () => [JOBS_KEY]);
}
