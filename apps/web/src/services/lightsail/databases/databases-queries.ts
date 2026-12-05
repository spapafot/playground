import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { lightsailQueryKeys, pollWhile, useLightsailMutation } from '../lightsail-queries';
import { databasesApi } from './databases-api';
import type {
  CreateDatabaseInput,
  DatabaseEvent,
  DatabaseLogPage,
  DatabaseSnapshotSummary,
  DatabaseSummary,
  DeleteDatabaseOptions,
  MasterPassword,
  PasswordVersion,
  UpdateDatabaseInput,
} from './databases-types';

/**
 * Keys under lightsailQueryKeys.database(name), so a change to the database refreshes its
 * events, logs and a shown password too. Database snapshots sit under the shared snapshots key,
 * which the Snapshots page invalidates as well.
 */
export const databaseQueryKeys = {
  events: (name: string) => [...lightsailQueryKeys.database(name), 'events'] as const,
  logStreams: (name: string) => [...lightsailQueryKeys.database(name), 'log-streams'] as const,
  logEvents: (name: string, streamName: string) =>
    [...lightsailQueryKeys.database(name), 'log-events', streamName] as const,
  password: (name: string, version: PasswordVersion) =>
    [...lightsailQueryKeys.database(name), 'password', version] as const,
  snapshots: [...lightsailQueryKeys.snapshots, 'database'] as const,
  snapshot: (name: string) => [...lightsailQueryKeys.snapshots, 'database', name] as const,
};

const TRANSITIONAL_DATABASE_STATES = new Set([
  'creating',
  'starting',
  'stopping',
  'rebooting',
  'modifying',
  'backing-up',
  'upgrading',
  'maintenance',
  'deleting',
]);
const TRANSITIONAL_SNAPSHOT_STATES = new Set(['creating', 'pending']);

export function isTransitionalDatabaseState(state: string): boolean {
  return TRANSITIONAL_DATABASE_STATES.has(state);
}

export function useDatabases(): UseQueryResult<DatabaseSummary[], ApiError> {
  return useQuery<DatabaseSummary[], ApiError>({
    queryKey: lightsailQueryKeys.databases,
    queryFn: databasesApi.listDatabases,
    refetchInterval: pollWhile((databases: DatabaseSummary[]) =>
      databases.some((database) => isTransitionalDatabaseState(database.state)),
    ),
  });
}

/** isEnabled false stops reading it, for example while it is being deleted. */
export function useDatabase(
  name: string,
  isEnabled = true,
): UseQueryResult<DatabaseSummary, ApiError> {
  return useQuery<DatabaseSummary, ApiError>({
    queryKey: lightsailQueryKeys.database(name),
    queryFn: () => databasesApi.getDatabase(name),
    enabled: isEnabled,
    refetchInterval: pollWhile((database: DatabaseSummary) =>
      isTransitionalDatabaseState(database.state),
    ),
  });
}

export function useDatabaseEvents(name: string): UseQueryResult<DatabaseEvent[], ApiError> {
  return useQuery<DatabaseEvent[], ApiError>({
    queryKey: databaseQueryKeys.events(name),
    queryFn: () => databasesApi.listEvents(name),
  });
}

export function useDatabaseLogStreams(name: string): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: databaseQueryKeys.logStreams(name),
    queryFn: () => databasesApi.listLogStreams(name),
  });
}

/** A log stream read forward page by page; fetchNextPage continues from the forward token. */
export function useDatabaseLogEvents(
  name: string,
  streamName: string | null,
): UseInfiniteQueryResult<InfiniteData<DatabaseLogPage, string | undefined>, ApiError> {
  return useInfiniteQuery<
    DatabaseLogPage,
    ApiError,
    InfiniteData<DatabaseLogPage, string | undefined>,
    readonly unknown[],
    string | undefined
  >({
    queryKey: databaseQueryKeys.logEvents(name, streamName ?? ''),
    queryFn: ({ pageParam }) => databasesApi.getLogEvents(name, streamName ?? '', pageParam),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextForwardToken ?? undefined,
    enabled: streamName !== null,
  });
}

/**
 * The master password, fetched only while it is shown and never kept in the cache after the
 * component that shows it goes away.
 */
export function useMasterPassword(
  name: string,
  version: PasswordVersion,
  isShown: boolean,
): UseQueryResult<MasterPassword, ApiError> {
  return useQuery<MasterPassword, ApiError>({
    queryKey: databaseQueryKeys.password(name, version),
    queryFn: () => databasesApi.getMasterPassword(name, version),
    enabled: isShown,
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
}

export function useDatabaseSnapshots(): UseQueryResult<DatabaseSnapshotSummary[], ApiError> {
  return useQuery<DatabaseSnapshotSummary[], ApiError>({
    queryKey: databaseQueryKeys.snapshots,
    queryFn: databasesApi.listSnapshots,
    refetchInterval: pollWhile((snapshots: DatabaseSnapshotSummary[]) =>
      snapshots.some((snapshot) => TRANSITIONAL_SNAPSHOT_STATES.has(snapshot.state)),
    ),
  });
}

export function useDatabaseSnapshot(
  name: string | null,
): UseQueryResult<DatabaseSnapshotSummary, ApiError> {
  return useQuery<DatabaseSnapshotSummary, ApiError>({
    queryKey: databaseQueryKeys.snapshot(name ?? ''),
    queryFn: () => databasesApi.getSnapshot(name ?? ''),
    enabled: name !== null,
  });
}

export function useCreateDatabase(): UseMutationResult<
  DatabaseSummary,
  ApiError,
  CreateDatabaseInput
> {
  return useLightsailMutation(databasesApi.createDatabase, [lightsailQueryKeys.databases], {
    changesCount: true,
  });
}

export interface DeleteDatabaseVariables {
  name: string;
  options: DeleteDatabaseOptions;
}

/** Also refreshes the snapshots, which gain the final snapshot when one is taken. */
export function useDeleteDatabase(): UseMutationResult<void, ApiError, DeleteDatabaseVariables> {
  return useLightsailMutation(
    ({ name, options }: DeleteDatabaseVariables) => databasesApi.deleteDatabase(name, options),
    [lightsailQueryKeys.databases, lightsailQueryKeys.snapshots],
    { changesCount: true },
  );
}

export type DatabaseStateAction = 'start' | 'stop' | 'reboot';

const STATE_ACTIONS: Record<DatabaseStateAction, (name: string) => Promise<void>> = {
  start: databasesApi.startDatabase,
  stop: databasesApi.stopDatabase,
  reboot: databasesApi.rebootDatabase,
};

export interface DatabaseStateActionVariables {
  name: string;
  action: DatabaseStateAction;
}

/** Start, Stop and Reboot; the refetch shows the transitional state and polls until it ends. */
export function useDatabaseStateAction(): UseMutationResult<
  void,
  ApiError,
  DatabaseStateActionVariables
> {
  return useLightsailMutation(
    ({ name, action }: DatabaseStateActionVariables) => STATE_ACTIONS[action](name),
    [lightsailQueryKeys.databases],
  );
}

export interface UpdateDatabaseVariables {
  name: string;
  changes: UpdateDatabaseInput;
}

export function useUpdateDatabase(): UseMutationResult<void, ApiError, UpdateDatabaseVariables> {
  return useLightsailMutation(
    ({ name, changes }: UpdateDatabaseVariables) => databasesApi.updateDatabase(name, changes),
    [lightsailQueryKeys.databases],
  );
}

export interface CreateDatabaseSnapshotVariables {
  databaseName: string;
  snapshotName: string;
}

export function useCreateDatabaseSnapshot(): UseMutationResult<
  DatabaseSnapshotSummary,
  ApiError,
  CreateDatabaseSnapshotVariables
> {
  return useLightsailMutation(
    ({ databaseName, snapshotName }: CreateDatabaseSnapshotVariables) =>
      databasesApi.createSnapshot(databaseName, snapshotName),
    // The database's events gain "Backing up database: <snapshot>"
    [lightsailQueryKeys.snapshots, lightsailQueryKeys.databases],
  );
}

export function useDeleteDatabaseSnapshot(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(databasesApi.deleteSnapshot, [lightsailQueryKeys.snapshots]);
}
