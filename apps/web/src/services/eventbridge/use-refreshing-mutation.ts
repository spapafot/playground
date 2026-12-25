import {
  type QueryKey,
  useMutation,
  type UseMutationResult,
  useQueryClient,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';

/**
 * A mutation that refetches a list, and everything cached under it, when it succeeds. Pass
 * `exact` for a deletion: the page of the deleted resource is still open then, and refetching it
 * would only answer 404.
 */
export function useRefreshingMutation<Variables, Result = void>(
  mutationFn: (variables: Variables) => Promise<Result>,
  queryKey: QueryKey,
  { exact = false }: { exact?: boolean } = {},
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    // Also after a failure: the resource may have changed elsewhere
    onSettled: () => queryClient.invalidateQueries({ queryKey, exact }),
  });
}
