import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { apiClient, type ApiError } from './client';
import { queryKeys } from './queries';
import type {
  CreatedQueue,
  CreateQueueInput,
  SendMessageInput,
  SentMessage,
  UpdateQueueInput,
} from './types';

/** Queue lists, queue details and the dashboard counts all change after a queue mutation. */
export function useInvalidateQueues(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.queues }),
      queryClient.invalidateQueries({ queryKey: queryKeys.services }),
    ]);
  };
}

export function useCreateQueue(): UseMutationResult<CreatedQueue, ApiError, CreateQueueInput> {
  const invalidateQueues = useInvalidateQueues();
  return useMutation<CreatedQueue, ApiError, CreateQueueInput>({
    mutationFn: apiClient.createQueue,
    onSuccess: invalidateQueues,
  });
}

export function useUpdateQueue(name: string): UseMutationResult<void, ApiError, UpdateQueueInput> {
  const invalidateQueues = useInvalidateQueues();
  return useMutation<void, ApiError, UpdateQueueInput>({
    mutationFn: (input) => apiClient.updateQueue(name, input),
    // Also after a failure: the form then offers to save over the new state
    onSettled: invalidateQueues,
  });
}

export function useDeleteQueue(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: apiClient.deleteQueue,
    onSuccess: async () => {
      // Exact match only: refetching the deleted queue's own detail query would show a 404
      // on the detail page before it navigates away.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.queues, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function usePurgeQueue(): UseMutationResult<void, ApiError, string> {
  const invalidateQueues = useInvalidateQueues();
  return useMutation<void, ApiError, string>({
    mutationFn: apiClient.purgeQueue,
    onSuccess: invalidateQueues,
  });
}

export function useSendMessage(
  queueName: string,
): UseMutationResult<SentMessage, ApiError, SendMessageInput> {
  const invalidateQueues = useInvalidateQueues();
  return useMutation<SentMessage, ApiError, SendMessageInput>({
    mutationFn: (input) => apiClient.sendMessage(queueName, input),
    onSuccess: invalidateQueues,
  });
}
