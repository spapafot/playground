import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { TagsChange } from '../eventbridge-types';
import { useRefreshingMutation } from '../use-refreshing-mutation';
import { isPipeInTransition } from './pipe-state';
import type { PipeDetail, PipeInput, PipeSummary } from './pipe-types';
import { pipesApi } from './pipes-api';

const TRANSITION_REFRESH_MS = 1000;

const pipeKeys = {
  all: ['eventbridge', 'pipes'] as const,
  lists: ['eventbridge', 'pipes', 'list'] as const,
  list: (sourceArn?: string) => ['eventbridge', 'pipes', 'list', sourceArn ?? null] as const,
  detail: (name: string) => ['eventbridge', 'pipes', 'detail', name] as const,
};

/** Every pipe, or the pipes that read from one source. */
export function usePipes(sourceArn?: string): UseQueryResult<PipeSummary[], ApiError> {
  return useQuery<PipeSummary[], ApiError>({
    queryKey: pipeKeys.list(sourceArn),
    queryFn: () => pipesApi.listPipes(sourceArn),
    refetchInterval: ({ state }) =>
      state.data?.some((pipe) => isPipeInTransition(pipe.state)) ? TRANSITION_REFRESH_MS : false,
  });
}

export function usePipe(name: string): UseQueryResult<PipeDetail, ApiError> {
  return useQuery<PipeDetail, ApiError>({
    queryKey: pipeKeys.detail(name),
    queryFn: () => pipesApi.getPipe(name),
    refetchInterval: ({ state }) =>
      state.data && isPipeInTransition(state.data.state) ? TRANSITION_REFRESH_MS : false,
  });
}

export function useCreatePipe() {
  return useRefreshingMutation(pipesApi.createPipe, pipeKeys.all);
}

export function useUpdatePipe(name: string) {
  return useRefreshingMutation(
    (input: PipeInput) => pipesApi.updatePipe(name, input),
    pipeKeys.all,
  );
}

export function useSetPipeRunning() {
  return useRefreshingMutation(
    ({ name, isRunning }: { name: string; isRunning: boolean }) =>
      isRunning ? pipesApi.startPipe(name) : pipesApi.stopPipe(name),
    pipeKeys.all,
  );
}

export function useDeletePipe() {
  // Only the lists: the details page of the deleted pipe may still be open
  return useRefreshingMutation(pipesApi.deletePipe, pipeKeys.lists);
}

export function useSetPipeTags(name: string) {
  return useRefreshingMutation(
    (change: TagsChange) => pipesApi.setTags(name, change),
    pipeKeys.all,
  );
}
