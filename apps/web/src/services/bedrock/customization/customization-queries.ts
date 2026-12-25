import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import {
  copyCustomModel,
  createCustomizationJob,
  deleteCustomModel,
  deleteInvocationLogging,
  getCustomizationJob,
  getCustomModel,
  getDataRetention,
  getInvocationLogging,
  listCustomizationJobs,
  listCustomModels,
  listLogGroups,
  listModelCopyJobs,
  saveDataRetention,
  saveInvocationLogging,
  stopCustomizationJob,
} from './customization-api';
import {
  type CustomModelRow,
  isRowRunning,
  toCustomModelRows,
} from './custom-models/custom-model-rows';
import { isJobRunning } from './customization-format';
import type {
  CopyModelInput,
  CustomizationJob,
  CustomModel,
  DataRetention,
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
  modelRows: [...MODELS_KEY, 'rows'] as const,
  model: (arn: string) => bedrockKeys.resource('custom-models', arn),
  jobs: JOBS_KEY,
  job: (arn: string) => bedrockKeys.resource('customization-jobs', arn),
  settings: SETTINGS_KEY,
  invocationLogging: [...SETTINGS_KEY, 'invocation-logging'] as const,
  dataRetention: [...SETTINGS_KEY, 'data-retention'] as const,
  logGroups: [...SETTINGS_KEY, 'log-groups'] as const,
};

/** The jobs come first, so the models hold what every finished job has made. */
async function listModelRows(): Promise<CustomModelRow[]> {
  const [jobs, copyJobs] = await Promise.all([listCustomizationJobs(), listModelCopyJobs()]);
  return toCustomModelRows(await listCustomModels(), jobs, copyJobs);
}

export function useCustomModelRows(): UseQueryResult<CustomModelRow[], ApiError> {
  return useQuery<CustomModelRow[], ApiError>({
    queryKey: customizationKeys.modelRows,
    queryFn: listModelRows,
    refetchInterval: (query) =>
      (query.state.data ?? []).some(isRowRunning) ? RUNNING_REFRESH_MS : false,
  });
}

export function useCustomModel(arn: string): UseQueryResult<CustomModel, ApiError> {
  return useQuery<CustomModel, ApiError>({
    queryKey: customizationKeys.model(arn),
    queryFn: () => getCustomModel(arn),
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
export function useCreateCustomizationJob() {
  return useBedrockMutation(createCustomizationJob, () => [
    JOBS_KEY,
    MODELS_KEY,
    bedrockKeys.serviceRoles,
  ]);
}

export function useStopCustomizationJob() {
  return useBedrockMutation(stopCustomizationJob, () => [JOBS_KEY, MODELS_KEY]);
}

export function useCopyCustomModel(arn: string) {
  return useBedrockMutation(
    (input: CopyModelInput) => copyCustomModel(arn, input),
    () => [MODELS_KEY],
  );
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

export function useDataRetention(): UseQueryResult<DataRetention, ApiError> {
  return useQuery<DataRetention, ApiError>({
    queryKey: customizationKeys.dataRetention,
    queryFn: getDataRetention,
  });
}

export function useSaveDataRetention() {
  return useBedrockMutation(saveDataRetention, () => [customizationKeys.dataRetention]);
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
