import {
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { invalidateEventBridge } from '../eventbridge-queries';
import { isInTransition } from './archive-state';
import type {
  ArchiveDetail,
  ArchiveEdit,
  ArchiveSummary,
  CreateArchiveInput,
  ReplayDetail,
  ReplaySummary,
  StartReplayInput,
} from './archive-types';
import { archivesApi } from './archives-api';

const TRANSITION_REFRESH_MS = 1000;

export const archiveKeys = {
  archives: ['eventbridge', 'archives'] as const,
  archive: (name: string) => ['eventbridge', 'archives', name] as const,
  replays: ['eventbridge', 'replays'] as const,
  replay: (name: string) => ['eventbridge', 'replays', name] as const,
};

export function useArchives(): UseQueryResult<ArchiveSummary[], ApiError> {
  return useQuery<ArchiveSummary[], ApiError>({
    queryKey: archiveKeys.archives,
    queryFn: archivesApi.listArchives,
    refetchInterval: ({ state }) =>
      state.data?.some((archive) => isInTransition(archive.state)) ? TRANSITION_REFRESH_MS : false,
  });
}

export function useArchive(name: string): UseQueryResult<ArchiveDetail, ApiError> {
  return useQuery<ArchiveDetail, ApiError>({
    queryKey: archiveKeys.archive(name),
    queryFn: () => archivesApi.getArchive(name),
    refetchInterval: ({ state }) =>
      state.data && isInTransition(state.data.state) ? TRANSITION_REFRESH_MS : false,
  });
}

export function useReplays(): UseQueryResult<ReplaySummary[], ApiError> {
  return useQuery<ReplaySummary[], ApiError>({
    queryKey: archiveKeys.replays,
    queryFn: archivesApi.listReplays,
    refetchInterval: ({ state }) =>
      state.data?.some((replay) => isInTransition(replay.state)) ? TRANSITION_REFRESH_MS : false,
  });
}

export function useReplay(name: string): UseQueryResult<ReplayDetail, ApiError> {
  return useQuery<ReplayDetail, ApiError>({
    queryKey: archiveKeys.replay(name),
    queryFn: () => archivesApi.getReplay(name),
    refetchInterval: ({ state }) =>
      state.data && isInTransition(state.data.state) ? TRANSITION_REFRESH_MS : false,
  });
}

/** Archives own a rule on their bus, so every change also refreshes the rules and the counts. */
function useEventBridgeMutation<Variables, Result>(
  mutationFn: (variables: Variables) => Promise<Result>,
  deletedKey?: (variables: Variables) => readonly string[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    // Also after a failure: the resource may have changed elsewhere
    onSettled: (_result, error, variables) =>
      invalidateEventBridge(queryClient, deletedKey && !error ? [deletedKey(variables)] : []),
  });
}

export function useCreateArchive() {
  return useEventBridgeMutation((input: CreateArchiveInput) => archivesApi.createArchive(input));
}

export function useUpdateArchive(name: string) {
  return useEventBridgeMutation((edit: ArchiveEdit) => archivesApi.updateArchive(name, edit));
}

export function useDeleteArchive() {
  return useEventBridgeMutation(archivesApi.deleteArchive, archiveKeys.archive);
}

export function useStartReplay() {
  return useEventBridgeMutation((input: StartReplayInput) => archivesApi.startReplay(input));
}

export function useCancelReplay() {
  return useEventBridgeMutation(archivesApi.cancelReplay);
}
