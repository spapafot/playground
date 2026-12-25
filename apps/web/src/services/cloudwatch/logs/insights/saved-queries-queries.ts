import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import {
  savedQueriesApi,
  type OpenedSavedQuery,
  type SavedQuery,
  type SaveQueryInput,
} from './saved-queries-api';

export const savedQueryKeys = {
  all: ['cloudwatch', 'insights', 'saved-queries'] as const,
};

export function useSavedQueries(): UseQueryResult<SavedQuery[], ApiError> {
  return useQuery<SavedQuery[], ApiError>({
    queryKey: savedQueryKeys.all,
    queryFn: savedQueriesApi.list,
  });
}

export interface SaveQueryVariables {
  input: SaveQueryInput;
  /** The saved query to change; a new one when null. */
  opened: OpenedSavedQuery | null;
}

/** Saves a new query, or the changes of the opened one. Answers the saved query's ID. */
export function useSaveQuery(): UseMutationResult<string, ApiError, SaveQueryVariables> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, SaveQueryVariables>({
    mutationFn: async ({ input, opened }) => {
      if (!opened) return (await savedQueriesApi.create(input)).id;
      const { id, ...loaded } = opened;
      await savedQueriesApi.update(id, input, loaded);
      return id;
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: savedQueryKeys.all });
    },
  });
}

export function useDeleteSavedQuery(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: savedQueriesApi.remove,
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: savedQueryKeys.all });
    },
  });
}
