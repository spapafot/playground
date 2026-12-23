import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { ecrQueryKeys } from '../ecr-queries';

const RULES_API_PATH = '/ecr/registry/cache-rules';

export interface CacheRule {
  /** The start of the names of cached repositories; ROOT for no prefix. */
  cachePrefix: string;
  upstreamUrl: string;
  /** ROOT when images of every upstream namespace are cached. */
  upstreamPrefix: string;
  credentialArn: string | null;
  createdAt: string | null;
}

export interface CreateCacheRuleInput {
  cachePrefix: string;
  upstreamUrl: string;
  upstreamPrefix: string;
  credentialArn?: string;
}

export interface CacheRuleValidation {
  isValid: boolean;
  failureReason: string | null;
}

const cacheRulesKey = [...ecrQueryKeys.registry, 'cache-rules'] as const;

function ruleApiPath(cachePrefix: string): string {
  return `${RULES_API_PATH}/${encodeURIComponent(cachePrefix)}`;
}

export function useCacheRules(): UseQueryResult<CacheRule[], ApiError> {
  return useQuery<CacheRule[], ApiError>({
    queryKey: cacheRulesKey,
    queryFn: async () => (await request<{ cacheRules: CacheRule[] }>(RULES_API_PATH)).cacheRules,
  });
}

export function useCreateCacheRule(): UseMutationResult<CacheRule, ApiError, CreateCacheRuleInput> {
  const queryClient = useQueryClient();
  return useMutation<CacheRule, ApiError, CreateCacheRuleInput>({
    mutationFn: async (input) =>
      (await request<{ cacheRule: CacheRule }>(RULES_API_PATH, { method: 'POST', body: input }))
        .cacheRule,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cacheRulesKey }),
  });
}

export function useUpdateCacheRuleCredentials(
  cachePrefix: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (credentialArn) =>
      request<void>(ruleApiPath(cachePrefix), { method: 'PATCH', body: { credentialArn } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cacheRulesKey }),
  });
}

export function useValidateCacheRule(): UseMutationResult<CacheRuleValidation, ApiError, string> {
  return useMutation<CacheRuleValidation, ApiError, string>({
    mutationFn: async (cachePrefix) =>
      (
        await request<{ validation: CacheRuleValidation }>(`${ruleApiPath(cachePrefix)}/validate`, {
          method: 'POST',
        })
      ).validation,
  });
}

export function useDeleteCacheRule(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (cachePrefix) => request<void>(ruleApiPath(cachePrefix), { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cacheRulesKey }),
  });
}
