import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { removeQueriesOnceUnused } from '../../../api/remove-queries-once-unused';
import type { SaveTagsInput } from '../apigateway-types';
import type { UsagePlan } from '../usage-plans/usage-plans-types';
import { apiKeysApi } from './api-keys-api';
import type {
  ApiKey,
  ApiKeyDetail,
  CreateApiKeyInput,
  ImportApiKeysInput,
  ImportApiKeysResult,
  UpdateApiKeyInput,
} from './api-keys-types';

export const apiKeyKeys = {
  all: ['apigateway', 'api-keys'] as const,
  detail: (keyId: string) => ['apigateway', 'api-keys', keyId] as const,
  usagePlans: (keyId: string) => ['apigateway', 'api-keys', keyId, 'usage-plans'] as const,
};

/** Plans list their keys by name, so a renamed or deleted key refreshes them too. */
const USAGE_PLANS_KEY = ['apigateway', 'usage-plans'] as const;

export function useApiKeys(): UseQueryResult<ApiKey[], ApiError> {
  return useQuery<ApiKey[], ApiError>({ queryKey: apiKeyKeys.all, queryFn: apiKeysApi.list });
}

export function useApiKey(keyId: string): UseQueryResult<ApiKeyDetail, ApiError> {
  return useQuery<ApiKeyDetail, ApiError>({
    queryKey: apiKeyKeys.detail(keyId),
    queryFn: () => apiKeysApi.get(keyId),
  });
}

export function useApiKeyUsagePlans(keyId: string): UseQueryResult<UsagePlan[], ApiError> {
  return useQuery<UsagePlan[], ApiError>({
    queryKey: apiKeyKeys.usagePlans(keyId),
    queryFn: () => apiKeysApi.listUsagePlans(keyId),
  });
}

export function useCreateApiKey(): UseMutationResult<ApiKeyDetail, ApiError, CreateApiKeyInput> {
  const queryClient = useQueryClient();
  return useMutation<ApiKeyDetail, ApiError, CreateApiKeyInput>({
    mutationFn: apiKeysApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiKeyKeys.all, exact: true }),
  });
}

export function useImportApiKeys(): UseMutationResult<
  ImportApiKeysResult,
  ApiError,
  ImportApiKeysInput
> {
  const queryClient = useQueryClient();
  return useMutation<ImportApiKeysResult, ApiError, ImportApiKeysInput>({
    mutationFn: apiKeysApi.importKeys,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiKeyKeys.all, exact: true }),
  });
}

export function useUpdateApiKey(
  keyId: string,
): UseMutationResult<ApiKeyDetail, ApiError, UpdateApiKeyInput> {
  const queryClient = useQueryClient();
  return useMutation<ApiKeyDetail, ApiError, UpdateApiKeyInput>({
    mutationFn: (input) => apiKeysApi.update(keyId, input),
    onSuccess: async (apiKey) => {
      queryClient.setQueryData(apiKeyKeys.detail(keyId), apiKey);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: apiKeyKeys.all, exact: true }),
        queryClient.invalidateQueries({ queryKey: USAGE_PLANS_KEY }),
      ]);
    },
  });
}

export function useDeleteApiKey(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: apiKeysApi.remove,
    onSuccess: async (_result, keyId) => {
      removeQueriesOnceUnused(queryClient, apiKeyKeys.detail(keyId));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: apiKeyKeys.all, exact: true }),
        queryClient.invalidateQueries({ queryKey: USAGE_PLANS_KEY }),
      ]);
    },
  });
}

export function useSetApiKeyTags(keyId: string): UseMutationResult<void, ApiError, SaveTagsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveTagsInput>({
    mutationFn: (input) => apiKeysApi.setTags(keyId, input),
    // Also after a failure, which may have saved a part
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: apiKeyKeys.detail(keyId), exact: true }),
  });
}
