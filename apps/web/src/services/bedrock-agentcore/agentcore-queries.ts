import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';

/** The second segment of every AgentCore query key; one or more per area folder. */
export type AgentCoreQueryArea =
  | 'shared'
  | 'agent-runtimes'
  | 'harnesses'
  | 'browsers'
  | 'browser-profiles'
  | 'code-interpreters'
  | 'tool-sessions'
  | 'gateways'
  | 'policy-engines'
  | 'capacity-providers'
  | 'configuration-bundles'
  | 'outbound-auth'
  | 'workload-identities'
  | 'memories'
  | 'knowledge-bases'
  | 'evaluations'
  | 'evaluators'
  | 'evaluation-configurations';

/**
 * Every AgentCore query key is ['bedrock-agentcore', <area>, ...]. Keep finer keys in the
 * area's own queries file under its prefix.
 */
export const agentCoreKeys = {
  all: ['bedrock-agentcore'] as const,
  area: (area: AgentCoreQueryArea) => ['bedrock-agentcore', area] as const,
  resource: (area: AgentCoreQueryArea, id: string) => ['bedrock-agentcore', area, id] as const,
  /** The same keys the shared ServiceRoleField and S3LocationField use for AgentCore. */
  serviceRoles: ['bedrock-agentcore', 'shared', 'service-roles'] as const,
  s3Buckets: ['bedrock-agentcore', 'shared', 's3-buckets'] as const,
  containerImages: ['bedrock-agentcore', 'shared', 'container-images'] as const,
  network: ['bedrock-agentcore', 'shared', 'network'] as const,
  instanceTypes: ['bedrock-agentcore', 'shared', 'instance-types'] as const,
  keyPairs: ['bedrock-agentcore', 'shared', 'key-pairs'] as const,
  instanceProfiles: ['bedrock-agentcore', 'shared', 'instance-profiles'] as const,
  capacityReservations: ['bedrock-agentcore', 'shared', 'capacity-reservations'] as const,
  topics: ['bedrock-agentcore', 'shared', 'topics'] as const,
  eventBuses: ['bedrock-agentcore', 'shared', 'event-buses'] as const,
  models: ['bedrock-agentcore', 'shared', 'models'] as const,
  tags: (arn: string) => ['bedrock-agentcore', 'shared', 'tags', arn] as const,
};

function startsWith(queryKey: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, index) => queryKey[index] === part);
}

/**
 * Refreshes every query under the given key prefixes, and the dashboard counts. Queries under
 * `deletedKeys` are left out: refetching a resource that was just deleted would answer 404.
 */
export async function invalidateAgentCore(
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

/** A mutation that refreshes the keys `invalidates` names once it settles, failed or not. */
export function useAgentCoreMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
  invalidates: (variables: Variables) => readonly QueryKey[],
  deletedKeys?: (variables: Variables) => readonly QueryKey[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: (_result, _error, variables) =>
      invalidateAgentCore(queryClient, invalidates(variables), deletedKeys?.(variables)),
  });
}
