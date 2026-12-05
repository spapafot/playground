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
  CreateSnapshotInput,
  SnapshotScope,
  SnapshotSummary,
} from './snapshots-types';

export const snapshotQueryKeys = {
  list: (scope: SnapshotScope) => [...ec2QueryKeys.area('snapshots'), 'list', scope] as const,
  detail: (snapshotId: string) => ec2QueryKeys.resource('snapshots', snapshotId),
};

export function isSnapshotPending(snapshot: SnapshotSummary): boolean {
  return snapshot.state === 'pending';
}

export function useSnapshots(scope: SnapshotScope): UseQueryResult<SnapshotSummary[], ApiError> {
  return useQuery<SnapshotSummary[], ApiError>({
    queryKey: snapshotQueryKeys.list(scope),
    queryFn: () => snapshotsApi.listSnapshots(scope),
    refetchInterval: (query) =>
      query.state.data?.some(isSnapshotPending) ? POLL_INTERVAL_MS : false,
  });
}

export function useSnapshot(snapshotId: string): UseQueryResult<SnapshotSummary, ApiError> {
  return useQuery<SnapshotSummary, ApiError>({
    queryKey: snapshotQueryKeys.detail(snapshotId),
    queryFn: () => snapshotsApi.getSnapshot(snapshotId),
    refetchInterval: (query) =>
      query.state.data && isSnapshotPending(query.state.data) ? POLL_INTERVAL_MS : false,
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
