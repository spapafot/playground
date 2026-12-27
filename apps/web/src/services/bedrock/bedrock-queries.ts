import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { getModelOptions } from './bedrock-api';
import type { ModelOptions } from './bedrock-types';

/** The second segment of every Bedrock query key; one or more per area folder. */
export type BedrockQueryArea =
  | 'shared'
  | 'foundation-models'
  | 'inference-profiles'
  | 'prompt-routers'
  | 'batch-inference'
  | 'provisioned-throughput'
  | 'custom-models'
  | 'customization-jobs'
  | 'settings'
  | 'knowledge-bases'
  | 'guardrails'
  | 'prompt-management'
  | 'flows'
  | 'automated-reasoning'
  | 'data-automation'
  | 'agents'
  | 'evaluations';

/**
 * Every Bedrock query key is ['bedrock', <area>, ...]. Keep finer keys in the area's own
 * queries file under its prefix, so another area can refresh it without knowing its shape.
 */
export const bedrockKeys = {
  all: ['bedrock'] as const,
  area: (area: BedrockQueryArea) => ['bedrock', area] as const,
  /** One resource of an area by its id, for example ['bedrock', 'guardrails', 'gr-abc']. */
  resource: (area: BedrockQueryArea, id: string) => ['bedrock', area, id] as const,
  modelOptions: ['bedrock', 'shared', 'model-options'] as const,
  /** The same keys the shared ServiceRoleField and S3LocationField use for Bedrock. */
  serviceRoles: ['bedrock', 'shared', 'service-roles'] as const,
  s3Buckets: ['bedrock', 'shared', 's3-buckets'] as const,
};

function startsWith(queryKey: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, index) => queryKey[index] === part);
}

/**
 * Refreshes every query under the given key prefixes, and the dashboard counts. Queries under
 * `deletedKeys` are left out: refetching a resource that was just deleted would answer 404 on
 * its page, which is still mounted while the next (lazy) page loads.
 */
export async function invalidateBedrock(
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
 * A mutation that refreshes the keys `invalidates` names once it settles, failed or not. Keys
 * of a resource that was just deleted belong in `deletedKeys`: they are not refetched.
 */
export function useBedrockMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
  invalidates: (variables: Variables) => readonly QueryKey[],
  deletedKeys?: (variables: Variables) => readonly QueryKey[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: (_result, _error, variables) =>
      invalidateBedrock(queryClient, invalidates(variables), deletedKeys?.(variables)),
  });
}

/** The model catalog never changes while the emulator runs. */
const MODEL_OPTIONS_STALE_TIME_MS = 5 * 60 * 1000;

export function useModelOptions(): UseQueryResult<ModelOptions, ApiError> {
  return useQuery<ModelOptions, ApiError>({
    queryKey: bedrockKeys.modelOptions,
    queryFn: getModelOptions,
    staleTime: MODEL_OPTIONS_STALE_TIME_MS,
  });
}
