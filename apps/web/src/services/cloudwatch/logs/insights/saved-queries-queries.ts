import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { savedQueriesApi, type SavedQuery, type SaveQueryInput } from './saved-queries-api';

export const savedQueryKeys = {
  all: ['cloudwatch', 'insights', 'saved-queries'] as const,
};

export function useSavedQueries(): UseQueryResult<SavedQuery[], ApiError> {
  return useQuery<SavedQuery[], ApiError>({
    queryKey: savedQueryKeys.all,
    queryFn: savedQueriesApi.list,
  });
}

/** Saves a new query, or replaces the one with `id`. Answers the saved query's ID. */
export function useSaveQuery(): UseMutationResult<
  string,
  ApiError,
  { id: string | null; input: SaveQueryInput }
> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, { id: string | null; input: SaveQueryInput }>({
    mutationFn: async ({ id, input }) => {
      if (id === null) return (await savedQueriesApi.create(input)).id;
      await savedQueriesApi.update(id, input);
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
