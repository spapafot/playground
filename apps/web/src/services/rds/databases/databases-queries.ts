import {
  type QueryKey,
  useQuery,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { DatabaseKind } from '../rds-paths';
import { rdsKeys, useRdsMutation } from '../rds-queries';
import { databasesApi } from './databases-api';
import type {
  ClusterEndpoint,
  DatabaseSnapshot,
  DeleteDatabaseInput,
  LogFile,
  PendingMaintenanceAction,
  RdsEvent,
  Recommendation,
} from './databases-types';

// Recommendations and pending maintenance change only when a database is modified, and the
// list asks for each row's, so they are not refetched on every visit
const PER_DATABASE_STALE_TIME_MS = 60 * 1000;

function databaseKey(kind: DatabaseKind, id: string): QueryKey {
  return kind === 'instance' ? rdsKeys.dbInstance(id) : rdsKeys.dbCluster(id);
}

/**
 * The area's finer keys. Each sits under the prefix of the area whose pages change it, so an
 * area that creates a snapshot or an event refreshes these too.
 */
export const databasesKeys = {
  events: (kind: DatabaseKind, id: string) => [...rdsKeys.area('events'), kind, id] as const,
  logFiles: (id: string) => [...rdsKeys.dbInstance(id), 'logs'] as const,
  logFile: (id: string, fileName: string) => [...rdsKeys.dbInstance(id), 'logs', fileName] as const,
  snapshots: (kind: DatabaseKind, id: string) =>
    kind === 'instance'
      ? ([...rdsKeys.area('snapshots'), 'of-db-instance', id] as const)
      : ([...rdsKeys.area('cluster-snapshots'), 'of-db-cluster', id] as const),
  pendingMaintenanceActions: (kind: DatabaseKind, id: string) =>
    [...databaseKey(kind, id), 'pending-maintenance-actions'] as const,
  recommendations: (kind: DatabaseKind, id: string) =>
    [...rdsKeys.area('recommendations'), kind, id] as const,
  clusterEndpoints: (id: string) => [...rdsKeys.dbCluster(id), 'endpoints'] as const,
};

/** Every action can change instances, clusters (members follow their cluster) and events. */
const LIFECYCLE_KEYS: readonly QueryKey[] = [
  rdsKeys.dbInstances,
  rdsKeys.dbClusters,
  rdsKeys.area('events'),
];
/** Stops and deletes can also leave a snapshot or a retained automated backup. */
const BACKUP_KEYS: readonly QueryKey[] = [
  rdsKeys.area('snapshots'),
  rdsKeys.area('cluster-snapshots'),
  rdsKeys.area('automated-backups'),
];

export function useDatabaseEvents(
  kind: DatabaseKind,
  id: string,
): UseQueryResult<RdsEvent[], ApiError> {
  return useQuery<RdsEvent[], ApiError>({
    queryKey: databasesKeys.events(kind, id),
    queryFn: () => databasesApi.listEvents(kind, id),
  });
}

export function useLogFiles(id: string): UseQueryResult<LogFile[], ApiError> {
  return useQuery<LogFile[], ApiError>({
    queryKey: databasesKeys.logFiles(id),
    queryFn: () => databasesApi.listLogFiles(id),
  });
}

/** One log file's whole text; `fileName` null keeps the query idle. */
export function useLogFileContent(
  id: string,
  fileName: string | null,
): UseQueryResult<string, ApiError> {
  return useQuery<string, ApiError>({
    queryKey: databasesKeys.logFile(id, fileName ?? ''),
    queryFn: () => databasesApi.readLogFile(id, fileName ?? ''),
    enabled: fileName !== null,
  });
}

export function useDatabaseSnapshots(
  kind: DatabaseKind,
  id: string,
): UseQueryResult<DatabaseSnapshot[], ApiError> {
  return useQuery<DatabaseSnapshot[], ApiError>({
    queryKey: databasesKeys.snapshots(kind, id),
    queryFn: () => databasesApi.listSnapshots(kind, id),
  });
}

export function usePendingMaintenanceActions(
  kind: DatabaseKind,
  id: string,
): UseQueryResult<PendingMaintenanceAction[], ApiError> {
  return useQuery<PendingMaintenanceAction[], ApiError>(pendingMaintenanceQuery(kind, id));
}

export function recommendationsQuery(kind: DatabaseKind, id: string) {
  return {
    queryKey: databasesKeys.recommendations(kind, id),
    queryFn: () => databasesApi.listRecommendations(kind, id),
    staleTime: PER_DATABASE_STALE_TIME_MS,
  };
}

export function pendingMaintenanceQuery(kind: DatabaseKind, id: string) {
  return {
    queryKey: databasesKeys.pendingMaintenanceActions(kind, id),
    queryFn: () => databasesApi.listPendingMaintenanceActions(kind, id),
    staleTime: PER_DATABASE_STALE_TIME_MS,
  };
}

export function useRecommendations(
  kind: DatabaseKind,
  id: string,
): UseQueryResult<Recommendation[], ApiError> {
  return useQuery<Recommendation[], ApiError>(recommendationsQuery(kind, id));
}

export function useClusterEndpoints(id: string): UseQueryResult<ClusterEndpoint[], ApiError> {
  return useQuery<ClusterEndpoint[], ApiError>({
    queryKey: databasesKeys.clusterEndpoints(id),
    queryFn: () => databasesApi.listClusterEndpoints(id),
  });
}

export function useStopInstance(): UseMutationResult<
  void,
  ApiError,
  { id: string; snapshotId?: string }
> {
  return useRdsMutation(
    ({ id, snapshotId }) => databasesApi.stopInstance(id, snapshotId),
    () => [...LIFECYCLE_KEYS, ...BACKUP_KEYS],
  );
}

export function useStartInstance(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(databasesApi.startInstance, () => LIFECYCLE_KEYS);
}

export function useRebootInstance(): UseMutationResult<
  void,
  ApiError,
  { id: string; forceFailover: boolean }
> {
  return useRdsMutation(
    ({ id, forceFailover }) => databasesApi.rebootInstance(id, forceFailover),
    () => LIFECYCLE_KEYS,
  );
}

export function usePromoteInstance(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(databasesApi.promoteInstance, () => [
    ...LIFECYCLE_KEYS,
    rdsKeys.area('automated-backups'),
  ]);
}

export function useDeleteInstance(): UseMutationResult<
  void,
  ApiError,
  { id: string; input: DeleteDatabaseInput }
> {
  return useRdsMutation(
    ({ id, input }) => databasesApi.deleteInstance(id, input),
    () => [...LIFECYCLE_KEYS, ...BACKUP_KEYS],
    ({ id }) => [rdsKeys.dbInstance(id), databasesKeys.recommendations('instance', id)],
  );
}

export function useStopCluster(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(databasesApi.stopCluster, () => LIFECYCLE_KEYS);
}

export function useStartCluster(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(databasesApi.startCluster, () => LIFECYCLE_KEYS);
}

export function useFailoverCluster(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(databasesApi.failoverCluster, () => LIFECYCLE_KEYS);
}

/** Deletes a cluster with its instances; none of them is refetched afterwards. */
export function useDeleteCluster(): UseMutationResult<
  void,
  ApiError,
  { id: string; memberIds: readonly string[]; input: DeleteDatabaseInput }
> {
  return useRdsMutation(
    ({ id, input }) => databasesApi.deleteCluster(id, input),
    () => [...LIFECYCLE_KEYS, ...BACKUP_KEYS],
    ({ id, memberIds }) => [
      rdsKeys.dbCluster(id),
      databasesKeys.recommendations('cluster', id),
      ...memberIds.flatMap((memberId) => [
        rdsKeys.dbInstance(memberId),
        databasesKeys.recommendations('instance', memberId),
      ]),
    ],
  );
}
