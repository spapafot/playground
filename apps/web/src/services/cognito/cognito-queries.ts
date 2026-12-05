import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, request } from '../../api/client';
import { queryKeys } from '../../api/queries';
import type { UserPoolDetail } from './cognito-types';

/**
 * Every Cognito query key starts with ['cognito']. Keys of one pool start with userPool(id),
 * so invalidating that key refreshes everything the pool's pages show.
 */
export const cognitoKeys = {
  all: ['cognito'] as const,
  userPools: ['cognito', 'user-pools'] as const,
  userPool: (poolId: string) => ['cognito', 'user-pools', poolId] as const,
  /** One area's queries inside a pool, for example poolPart(poolId, 'users', userName). */
  poolPart: (poolId: string, ...parts: string[]) =>
    ['cognito', 'user-pools', poolId, ...parts] as const,
};

/** "<region>_<id>", the API's own rule; anything else cannot be a user pool. */
const USER_POOL_ID_PATTERN = /^[\w-]+_[0-9a-zA-Z]+$/;

export function isUserPoolId(poolId: string): boolean {
  return USER_POOL_ID_PATTERN.test(poolId);
}

export function userPoolApiPath(poolId: string): string {
  return `/cognito/user-pools/${encodeURIComponent(poolId)}`;
}

export async function getUserPool(poolId: string): Promise<UserPoolDetail> {
  return (await request<{ userPool: UserPoolDetail }>(userPoolApiPath(poolId))).userPool;
}

/** The pool detail: side navigation, overview and every settings section read it. */
export function useUserPool(poolId: string): UseQueryResult<UserPoolDetail, ApiError> {
  return useQuery<UserPoolDetail, ApiError>({
    queryKey: cognitoKeys.userPool(poolId),
    queryFn: () => getUserPool(poolId),
    // An ID that cannot be a pool would only earn a 400; the pages show "not found" instead
    enabled: isUserPoolId(poolId),
  });
}

function startsWith(queryKey: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, index) => queryKey[index] === part);
}

/**
 * Refreshes every query under the given key prefixes, and the dashboard counts. Queries under
 * `deletedKeys` are left out: refetching a resource that was just deleted would answer 404 on
 * its page, which is still mounted while the next (lazy) page loads. They expire on their own.
 */
export async function invalidateCognito(
  queryClient: QueryClient,
  keys: readonly QueryKey[],
  deletedKeys: readonly QueryKey[] = [],
): Promise<void> {
  await Promise.all([
    ...keys.map((prefix) =>
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          startsWith(queryKey, prefix) &&
          !deletedKeys.some((deletedKey) => startsWith(queryKey, deletedKey)),
      }),
    ),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

/**
 * A mutation that refreshes the keys `invalidates` names once it settles, failed or not (a
 * failed save may still have changed part of a pool). Pass cognitoKeys.userPool(poolId) to
 * refresh a whole pool. Keys of a resource that was just deleted belong in `deletedKeys`: they
 * are not refetched (see invalidateCognito), even when they sit under an invalidated prefix.
 */
export function useCognitoMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
  invalidates: (variables: Variables) => readonly QueryKey[],
  deletedKeys?: (variables: Variables) => readonly QueryKey[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: (_result, _error, variables) =>
      invalidateCognito(queryClient, invalidates(variables), deletedKeys?.(variables)),
  });
}
