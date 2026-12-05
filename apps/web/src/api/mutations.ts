import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { apiClient, type ApiError } from './client';
import { queryKeys } from './queries';
import type { CreatedQueue, CreateQueueInput, SendMessageInput, SentMessage } from './types';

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

export interface QueueUpdate {
  attributes: Record<string, string>;
  /** The complete new tag set. Leave out when the tags did not change. */
  tags?: Record<string, string>;
}

export function useUpdateQueue(name: string): UseMutationResult<void, ApiError, QueueUpdate> {
  const invalidateQueues = useInvalidateQueues();
  return useMutation<void, ApiError, QueueUpdate>({
    mutationFn: async ({ attributes, tags }) => {
      await apiClient.updateQueue(name, attributes);
      if (tags) {
        await apiClient.setQueueTags(name, tags);
      }
    },
    // Also after a failure: the attributes may have been saved before the tags failed.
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
