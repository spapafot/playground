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
import { rdsSharedApi } from './rds-api';
import type {
  DbCluster,
  DbInstance,
  EngineVersion,
  OrderableInstanceClass,
  SaveTagsInput,
  ServedEngine,
  Tag,
} from './rds-types';

/** The second segment of every RDS query key. */
export type RdsQueryArea =
  | 'db-instances'
  | 'db-clusters'
  | 'engine-versions'
  | 'orderable-instance-classes'
  | 'tags'
  | 'snapshots'
  | 'cluster-snapshots'
  | 'automated-backups'
  | 'export-tasks'
  | 'subnet-groups'
  | 'parameter-groups'
  | 'cluster-parameter-groups'
  | 'option-groups'
  | 'events'
  | 'event-subscriptions'
  | 'recommendations'
  | 'certificates'
  | 'dashboard'
  | 'proxies'
  | 'integrations'
  | 'query-editor'
  | 'insights'
  | 'pickers'
  | 'reserved-instances'
  | 'reserved-offerings'
  | 'capacity-reservations';

/**
 * Every RDS query key is ['rds', <area>, ...]. Keep finer keys in the area's own queries file
 * under its prefix, so another area can refresh them without knowing their shape.
 */
export const rdsKeys = {
  all: ['rds'] as const,
  area: (area: RdsQueryArea) => ['rds', area] as const,
  resource: (area: RdsQueryArea, id: string) => ['rds', area, id] as const,
  dbInstances: ['rds', 'db-instances'] as const,
  dbInstance: (id: string) => ['rds', 'db-instances', id] as const,
  dbClusters: ['rds', 'db-clusters'] as const,
  dbCluster: (id: string) => ['rds', 'db-clusters', id] as const,
  engineVersions: (engine?: ServedEngine) => ['rds', 'engine-versions', engine ?? 'all'] as const,
  orderableInstanceClasses: (engine: ServedEngine, engineVersion?: string) =>
    ['rds', 'orderable-instance-classes', engine, engineVersion ?? 'all'] as const,
  tags: (resourceArn: string) => ['rds', 'tags', resourceArn] as const,
};

/** The instance and cluster lists refresh while something is changing (all settle in ~1 s). */
export const TRANSITION_POLL_INTERVAL_MS = 1000;
// Every status RDS stays in until someone acts: ready, stopped, retained, finished or broken.
// Anything else (creating, modifying, backing-up, deleting...) settles by itself within ~1 s
const SETTLED_STATUSES = new Set([
  'available',
  'active',
  'inactive',
  'stopped',
  'retained',
  'failed',
  'incompatible-parameters',
  'incompatible-network',
  'incompatible-option-group',
  'incompatible-restore',
  'incompatible-credentials',
  'inaccessible-encryption-credentials',
  'storage-full',
  'COMPLETE',
  'CANCELED',
  'FAILED',
]);

/** Whether a status is one the emulator moves on from by itself (creating, modifying...). */
export function isTransitionalStatus(status: string): boolean {
  return !SETTLED_STATUSES.has(status);
}

function pollWhileTransitional<Item extends { status: string }>(
  items: readonly Item[] | undefined,
): number | false {
  return items?.some((item) => isTransitionalStatus(item.status))
    ? TRANSITION_POLL_INTERVAL_MS
    : false;
}

// The engine catalog never changes while the emulator runs
const CATALOG_STALE_TIME_MS = 5 * 60 * 1000;

function startsWith(queryKey: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, index) => queryKey[index] === part);
}

/**
 * Refreshes every query under the given key prefixes, and the dashboard counts. Queries under
 * `deletedKeys` are left out: refetching a resource that was just deleted would answer 404 on
 * its page, which is still mounted while the next (lazy) page loads.
 */
export async function invalidateRds(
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
export function useRdsMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
  invalidates: (variables: Variables) => readonly QueryKey[],
  deletedKeys?: (variables: Variables) => readonly QueryKey[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: (_result, _error, variables) =>
      invalidateRds(queryClient, invalidates(variables), deletedKeys?.(variables)),
  });
}

/** Every DB instance; polls while one of them is changing state. */
export function useDbInstances(): UseQueryResult<DbInstance[], ApiError> {
  return useQuery<DbInstance[], ApiError>({
    queryKey: rdsKeys.dbInstances,
    queryFn: rdsSharedApi.listDbInstances,
    refetchInterval: (query) => pollWhileTransitional(query.state.data),
  });
}

export function useDbInstance(id: string): UseQueryResult<DbInstance, ApiError> {
  return useQuery<DbInstance, ApiError>({
    queryKey: rdsKeys.dbInstance(id),
    queryFn: () => rdsSharedApi.getDbInstance(id),
    refetchInterval: (query) =>
      query.state.data && isTransitionalStatus(query.state.data.status)
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

/** Every DB cluster; polls while one of them is changing state. */
export function useDbClusters(): UseQueryResult<DbCluster[], ApiError> {
  return useQuery<DbCluster[], ApiError>({
    queryKey: rdsKeys.dbClusters,
    queryFn: rdsSharedApi.listDbClusters,
    refetchInterval: (query) => pollWhileTransitional(query.state.data),
  });
}

export function useDbCluster(id: string): UseQueryResult<DbCluster, ApiError> {
  return useQuery<DbCluster, ApiError>({
    queryKey: rdsKeys.dbCluster(id),
    queryFn: () => rdsSharedApi.getDbCluster(id),
    refetchInterval: (query) =>
      query.state.data && isTransitionalStatus(query.state.data.status)
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useEngineVersions(
  engine?: ServedEngine,
): UseQueryResult<EngineVersion[], ApiError> {
  return useQuery<EngineVersion[], ApiError>({
    queryKey: rdsKeys.engineVersions(engine),
    queryFn: () => rdsSharedApi.listEngineVersions(engine),
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function useOrderableInstanceClasses(
  engine: ServedEngine,
  engineVersion?: string,
): UseQueryResult<OrderableInstanceClass[], ApiError> {
  return useQuery<OrderableInstanceClass[], ApiError>({
    queryKey: rdsKeys.orderableInstanceClasses(engine, engineVersion),
    queryFn: () => rdsSharedApi.listOrderableInstanceClasses(engine, engineVersion),
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function useRdsTags(resourceArn: string): UseQueryResult<Tag[], ApiError> {
  return useQuery<Tag[], ApiError>({
    queryKey: rdsKeys.tags(resourceArn),
    queryFn: () => rdsSharedApi.listTags(resourceArn),
    enabled: resourceArn !== '',
  });
}

/** Saves a resource's tags; refreshes its tags and the instance and cluster lists. */
export function useSaveRdsTags(): UseMutationResult<void, ApiError, SaveTagsInput> {
  return useRdsMutation(rdsSharedApi.saveTags, ({ resourceArn }) => [
    rdsKeys.tags(resourceArn),
    rdsKeys.dbInstances,
    rdsKeys.dbClusters,
  ]);
}
