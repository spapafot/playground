import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { cognitoKeys, useCognitoMutation } from '../cognito-queries';
import type { DeletionProtection, UserPoolSummary } from '../cognito-types';
import { poolsApi } from './pools-api';
import type {
  ProvisionedLimit,
  ProvisionedLimitCategory,
  SetUpApplicationInput,
  SetUpApplicationResult,
  SwitchableTier,
} from './pools-types';

export const poolsKeys = {
  tags: (poolId: string) => cognitoKeys.poolPart(poolId, 'tags'),
  provisionedLimit: (category: string) =>
    [...cognitoKeys.all, 'provisioned-limits', category] as const,
};

export function useUserPools(enabled = true): UseQueryResult<UserPoolSummary[], ApiError> {
  return useQuery<UserPoolSummary[], ApiError>({
    queryKey: cognitoKeys.userPools,
    queryFn: poolsApi.listUserPools,
    enabled,
  });
}

export function usePoolTags(poolId: string): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: poolsKeys.tags(poolId),
    queryFn: () => poolsApi.getTags(poolId),
    enabled: poolId !== '',
  });
}

export function useProvisionedLimit(
  category: ProvisionedLimitCategory | null,
): UseQueryResult<ProvisionedLimit, ApiError> {
  return useQuery<ProvisionedLimit, ApiError>({
    queryKey: poolsKeys.provisionedLimit(category ?? ''),
    queryFn: () => poolsApi.getProvisionedLimit(category as ProvisionedLimitCategory),
    enabled: category !== null,
  });
}

export function useSetUpApplication(): UseMutationResult<
  SetUpApplicationResult,
  ApiError,
  SetUpApplicationInput
> {
  return useCognitoMutation(poolsApi.setUpApplication, () => [cognitoKeys.userPools]);
}

interface PoolDeletion {
  poolId: string;
  domains: readonly string[];
}

/**
 * Only the list is refreshed. The deleted pool's own queries are left to expire: a navigation
 * to a lazy page keeps the leaving page mounted for a moment, and dropping or invalidating its
 * pool query there makes it fetch the deleted pool again (a 404).
 */
export function useDeleteUserPool(
  onDeleted: () => void,
): UseMutationResult<void, ApiError, PoolDeletion> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, PoolDeletion>({
    mutationFn: ({ poolId, domains }) => poolsApi.deleteUserPool(poolId, domains),
    onSuccess: async () => {
      onDeleted();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cognitoKeys.userPools, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

interface PoolChange<Value> {
  poolId: string;
  value: Value;
}

/** The list shows the name too, so its key (a prefix of every pool key) is refreshed. */
export function useRenameUserPool(): UseMutationResult<void, ApiError, PoolChange<string>> {
  return useCognitoMutation(
    ({ poolId, value }) => poolsApi.renameUserPool(poolId, value),
    () => [cognitoKeys.userPools],
  );
}

export function useSetFeaturePlan(): UseMutationResult<void, ApiError, PoolChange<SwitchableTier>> {
  return useCognitoMutation(
    ({ poolId, value }) => poolsApi.setFeaturePlan(poolId, value),
    ({ poolId }) => [cognitoKeys.userPool(poolId)],
  );
}

export function useSetDeletionProtection(): UseMutationResult<
  void,
  ApiError,
  PoolChange<DeletionProtection>
> {
  return useCognitoMutation(
    ({ poolId, value }) => poolsApi.setDeletionProtection(poolId, value),
    ({ poolId }) => [cognitoKeys.userPool(poolId)],
  );
}

interface TagsChange {
  tags: Record<string, string>;
  /** The tags that the form was opened with. */
  loaded: Record<string, string>;
}

/** The pool detail carries the tags too, so the whole pool is refreshed. */
export function useSetPoolTags(): UseMutationResult<void, ApiError, PoolChange<TagsChange>> {
  return useCognitoMutation(
    ({ poolId, value }) => poolsApi.setTags(poolId, value.tags, value.loaded),
    ({ poolId }) => [cognitoKeys.userPool(poolId)],
  );
}
