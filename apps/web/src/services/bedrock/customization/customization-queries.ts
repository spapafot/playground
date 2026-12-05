import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import {
  createFineTuningJob,
  deleteCustomModel,
  deleteInvocationLogging,
  getCustomizationJob,
  getCustomModel,
  getInvocationLogging,
  listCustomizationJobs,
  listCustomModels,
  listLogGroups,
  saveInvocationLogging,
  stopCustomizationJob,
} from './customization-api';
import { isJobRunning } from './customization-format';
import type {
  CustomizationJob,
  CustomizationJobSummary,
  CustomModel,
  CustomModelSummary,
  InvocationLogging,
  LogGroup,
} from './customization-types';

const MODELS_KEY = bedrockKeys.area('custom-models');
const JOBS_KEY = bedrockKeys.area('customization-jobs');
const SETTINGS_KEY = bedrockKeys.area('settings');
/** Fine-tuning jobs finish within a second in the emulator. */
const RUNNING_REFRESH_MS = 2000;

export const customizationKeys = {
  models: MODELS_KEY,
  modelList: [...MODELS_KEY, 'list'] as const,
  model: (arn: string) => bedrockKeys.resource('custom-models', arn),
  jobs: JOBS_KEY,
  jobList: [...JOBS_KEY, 'list'] as const,
  job: (arn: string) => bedrockKeys.resource('customization-jobs', arn),
  settings: SETTINGS_KEY,
  invocationLogging: [...SETTINGS_KEY, 'invocation-logging'] as const,
  logGroups: [...SETTINGS_KEY, 'log-groups'] as const,
};

export function useCustomModels(): UseQueryResult<CustomModelSummary[], ApiError> {
  return useQuery<CustomModelSummary[], ApiError>({
    queryKey: customizationKeys.modelList,
    queryFn: listCustomModels,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((model) => model.status === 'Creating')
        ? RUNNING_REFRESH_MS
        : false,
  });
}

export function useCustomModel(arn: string): UseQueryResult<CustomModel, ApiError> {
  return useQuery<CustomModel, ApiError>({
    queryKey: customizationKeys.model(arn),
    queryFn: () => getCustomModel(arn),
  });
}

export function useCustomizationJobs(): UseQueryResult<CustomizationJobSummary[], ApiError> {
  return useQuery<CustomizationJobSummary[], ApiError>({
    queryKey: customizationKeys.jobList,
    queryFn: listCustomizationJobs,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((job) => isJobRunning(job.status)) ? RUNNING_REFRESH_MS : false,
  });
}

export function useCustomizationJob(arn: string): UseQueryResult<CustomizationJob, ApiError> {
  return useQuery<CustomizationJob, ApiError>({
    queryKey: customizationKeys.job(arn),
    queryFn: () => getCustomizationJob(arn),
    refetchInterval: (query) =>
      isJobRunning(query.state.data?.status ?? null) ? RUNNING_REFRESH_MS : false,
  });
}

/** A finished job adds a custom model; a new role shows up in every role picker. */
export function useCreateFineTuningJob() {
  return useBedrockMutation(createFineTuningJob, () => [
    JOBS_KEY,
    MODELS_KEY,
    bedrockKeys.serviceRoles,
  ]);
}

export function useStopCustomizationJob() {
  return useBedrockMutation(stopCustomizationJob, () => [JOBS_KEY]);
}

export function useDeleteCustomModel() {
  return useBedrockMutation(
    deleteCustomModel,
    () => [MODELS_KEY],
    (arn) => [customizationKeys.model(arn)],
  );
}

export function useInvocationLogging(): UseQueryResult<InvocationLogging | null, ApiError> {
  return useQuery<InvocationLogging | null, ApiError>({
    queryKey: customizationKeys.invocationLogging,
    queryFn: getInvocationLogging,
  });
}

export function useLogGroups(enabled: boolean): UseQueryResult<LogGroup[], ApiError> {
  return useQuery<LogGroup[], ApiError>({
    queryKey: customizationKeys.logGroups,
    queryFn: listLogGroups,
    enabled,
  });
}

export function useSaveInvocationLogging() {
  return useBedrockMutation(saveInvocationLogging, () => [SETTINGS_KEY, bedrockKeys.serviceRoles]);
}

export function useDeleteInvocationLogging() {
  return useBedrockMutation(deleteInvocationLogging, () => [SETTINGS_KEY]);
}
