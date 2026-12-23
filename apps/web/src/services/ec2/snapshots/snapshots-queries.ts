import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { POLL_INTERVAL_MS, invalidateAfterDelete } from '../volumes/volumes-queries';
import { snapshotsApi } from './snapshots-api';
import type {
  CopySnapshotInput,
  CreateImageFromSnapshotInput,
  CreateSnapshotInput,
  FastSnapshotRestore,
  SnapshotLock,
  SnapshotPermissions,
  SnapshotScope,
  SnapshotSummary,
} from './snapshots-types';

export const snapshotQueryKeys = {
  list: (scope: SnapshotScope) => [...ec2QueryKeys.area('snapshots'), 'list', scope] as const,
  detail: (snapshotId: string) => ec2QueryKeys.resource('snapshots', snapshotId),
  permissions: (snapshotId: string) =>
    [...ec2QueryKeys.resource('snapshots', snapshotId), 'permissions'] as const,
  lock: (snapshotId: string) =>
    [...ec2QueryKeys.resource('snapshots', snapshotId), 'lock'] as const,
  fastRestores: (snapshotId: string) =>
    [...ec2QueryKeys.resource('snapshots', snapshotId), 'fast-restores'] as const,
};

const TRANSITIONAL_RESTORE_STATES = new Set(['enabling', 'optimizing', 'disabling']);

/** The snapshot is being made, or moves between the storage tiers. */
export function isSnapshotTransitional(snapshot: SnapshotSummary): boolean {
  return snapshot.state === 'pending' || isTiering(snapshot);
}

export function isTiering(snapshot: SnapshotSummary): boolean {
  return snapshot.tiering?.status?.endsWith('-in-progress') ?? false;
}

export function useSnapshots(scope: SnapshotScope): UseQueryResult<SnapshotSummary[], ApiError> {
  return useQuery<SnapshotSummary[], ApiError>({
    queryKey: snapshotQueryKeys.list(scope),
    queryFn: () => snapshotsApi.listSnapshots(scope),
    refetchInterval: (query) =>
      query.state.data?.some(isSnapshotTransitional) ? POLL_INTERVAL_MS : false,
  });
}

export function useSnapshot(snapshotId: string): UseQueryResult<SnapshotSummary, ApiError> {
  return useQuery<SnapshotSummary, ApiError>({
    queryKey: snapshotQueryKeys.detail(snapshotId),
    queryFn: () => snapshotsApi.getSnapshot(snapshotId),
    refetchInterval: (query) =>
      query.state.data && isSnapshotTransitional(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

/** The Volumes split panel counts backed-up volumes from the snapshots, so both refresh. */
export function useCreateSnapshots(): UseMutationResult<
  SnapshotSummary[],
  ApiError,
  CreateSnapshotInput
> {
  const queryClient = useQueryClient();
  return useMutation<SnapshotSummary[], ApiError, CreateSnapshotInput>({
    mutationFn: snapshotsApi.createSnapshots,
    onSuccess: () => invalidateEc2Areas(queryClient, ['snapshots', 'volumes']),
  });
}

export function useCopySnapshot(
  snapshotId: string,
): UseMutationResult<string, ApiError, CopySnapshotInput> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, CopySnapshotInput>({
    mutationFn: (input) => snapshotsApi.copySnapshot(snapshotId, input),
    onSuccess: () => invalidateEc2Areas(queryClient, ['snapshots']),
  });
}

export function useDeleteSnapshot(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: snapshotsApi.deleteSnapshot,
    onSuccess: (_result, snapshotId) => invalidateAfterDelete(queryClient, 'snapshots', snapshotId),
  });
}

export function useSnapshotPermissions(
  snapshotId: string,
): UseQueryResult<SnapshotPermissions, ApiError> {
  return useQuery<SnapshotPermissions, ApiError>({
    queryKey: snapshotQueryKeys.permissions(snapshotId),
    queryFn: () => snapshotsApi.getPermissions(snapshotId),
  });
}

export function useSnapshotLock(snapshotId: string): UseQueryResult<SnapshotLock | null, ApiError> {
  return useQuery<SnapshotLock | null, ApiError>({
    queryKey: snapshotQueryKeys.lock(snapshotId),
    queryFn: () => snapshotsApi.getLock(snapshotId),
  });
}

export function useFastSnapshotRestores(
  snapshotId: string,
): UseQueryResult<FastSnapshotRestore[], ApiError> {
  return useQuery<FastSnapshotRestore[], ApiError>({
    queryKey: snapshotQueryKeys.fastRestores(snapshotId),
    queryFn: () => snapshotsApi.listFastRestores(snapshotId),
    refetchInterval: (query) =>
      query.state.data?.some((restore) => TRANSITIONAL_RESTORE_STATES.has(restore.state ?? ''))
        ? POLL_INTERVAL_MS
        : false,
  });
}

/** Any change of a snapshot's sharing, lock, fast restore or storage tier. */
export function useSnapshotSettingMutation<Variables>(
  mutationFn: (variables: Variables) => Promise<void>,
): UseMutationResult<void, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Variables>({
    mutationFn,
    // Also after an error: some of these saves take two calls, and only the second one failed
    onSettled: () => invalidateEc2Areas(queryClient, ['snapshots']),
  });
}

export function useCreateImageFromSnapshot(
  snapshotId: string,
): UseMutationResult<string, ApiError, CreateImageFromSnapshotInput> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, CreateImageFromSnapshotInput>({
    mutationFn: (input) => snapshotsApi.createImage(snapshotId, input),
    onSuccess: () => invalidateEc2Areas(queryClient, ['images', 'snapshots']),
  });
}
