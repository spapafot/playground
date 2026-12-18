import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import type { SavedTestEvent } from '../test-events';

function shareableEventsKey(functionName: string) {
  return ['lambda', 'functions', functionName, 'shareable-test-events'] as const;
}

function eventPath(functionName: string, eventName: string): string {
  return `${functionApiPath(functionName)}/shareable-test-events/${encodeURIComponent(eventName)}`;
}

/** The function's shareable test events, kept in EventBridge Schemas as the console keeps them. */
export function useShareableTestEvents(functionName: string) {
  return useQuery<SavedTestEvent[], ApiError>({
    queryKey: shareableEventsKey(functionName),
    queryFn: async () =>
      (
        await request<{ events: SavedTestEvent[] }>(
          `${functionApiPath(functionName)}/shareable-test-events`,
        )
      ).events,
  });
}

export function useSaveShareableTestEvent(functionName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SavedTestEvent>({
    mutationFn: ({ name, event }) =>
      request<void>(eventPath(functionName, name), { method: 'PUT', body: { event } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shareableEventsKey(functionName) }),
  });
}

export function useDeleteShareableTestEvent(functionName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (name) => request<void>(eventPath(functionName, name), { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shareableEventsKey(functionName) }),
  });
}
