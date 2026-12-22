import {
  useMutation,
  useQueryClient,
  type QueryKey,
  type UseMutationResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';

interface DeleteMutationOptions<Id> {
  mutationFn: (id: Id) => Promise<void>;
  /** The key of the deleted resource's own queries, which are never fetched again. */
  detailKey: (id: Id) => QueryKey;
  /** The prefixes the deletion refreshes, such as the list. */
  refreshes: readonly QueryKey[];
}

/** Deletes a resource from its list or from its own page, which stays up until the next loads. */
export function useDeleteMutation<Id>({
  mutationFn,
  detailKey,
  refreshes,
}: DeleteMutationOptions<Id>): UseMutationResult<void, ApiError, Id> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Id>({
    mutationFn,
    onSuccess: (_result, id) => refreshAfterDelete(queryClient, detailKey(id), refreshes),
    // The resource may have changed, or be gone already
    onError: async () => {
      await Promise.all(refreshes.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
