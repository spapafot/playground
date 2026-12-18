import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { redriveApi, type MessageMoveTask, type StartRedriveInput } from './redrive-api';

const ACTIVE_TASK_POLL_INTERVAL_MS = 2000;
const ACTIVE_STATUSES = new Set(['RUNNING', 'CANCELLING']);

/** Under the queue's key, so the queue mutations that refresh it refresh these too. */
const redriveKeys = {
  tasks: (queueName: string) => [...queryKeys.queue(queueName), 'message-move-tasks'] as const,
  sources: (queueName: string) => [...queryKeys.queue(queueName), 'dead-letter-sources'] as const,
};

export function isActiveTask(task: MessageMoveTask): boolean {
  return ACTIVE_STATUSES.has(task.status);
}

/** Refreshes itself while a task moves messages. */
export function useRedriveTasks(queueName: string): UseQueryResult<MessageMoveTask[], ApiError> {
  return useQuery<MessageMoveTask[], ApiError>({
    queryKey: redriveKeys.tasks(queueName),
    queryFn: () => redriveApi.listTasks(queueName),
    refetchInterval: ({ state }) =>
      state.data?.some(isActiveTask) ? ACTIVE_TASK_POLL_INTERVAL_MS : false,
  });
}

export function useDeadLetterSources(queueName: string): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: redriveKeys.sources(queueName),
    queryFn: () => redriveApi.listSourceQueues(queueName),
  });
}

export function useStartRedrive(
  queueName: string,
): UseMutationResult<{ taskHandle: string }, ApiError, StartRedriveInput> {
  const queryClient = useQueryClient();
  return useMutation<{ taskHandle: string }, ApiError, StartRedriveInput>({
    mutationFn: (input) => redriveApi.startTask(queueName, input),
    // The messages move to other queues too, so every queue is refreshed
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.queues }),
  });
}

export function useCancelRedrive(
  queueName: string,
): UseMutationResult<{ messagesMoved: number }, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<{ messagesMoved: number }, ApiError, string>({
    mutationFn: (taskHandle) => redriveApi.cancelTask(queueName, taskHandle),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.queues }),
  });
}
