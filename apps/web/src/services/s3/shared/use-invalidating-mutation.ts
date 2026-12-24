import {
  useMutation,
  useQueryClient,
  type QueryKey,
  type UseMutationResult,
} from '@tanstack/react-query';

import { type ApiError, isChangedSinceOpened } from '../../../api/client';

/**
 * A mutation that refreshes the given queries when it succeeds. Deletes name the list key only:
 * refetching the deleted resource itself would flash "not found" before its page navigates away.
 * It refreshes them too when the save was refused because of a change elsewhere, so that the form
 * can offer to save over the new state (useLoadedValue).
 */
export function useInvalidatingMutation<Input, Output = void>(
  mutationFn: (input: Input) => Promise<Output>,
  invalidatedKeys: readonly QueryKey[],
): UseMutationResult<Output, ApiError, Input> {
  const queryClient = useQueryClient();

  async function refresh(): Promise<void> {
    await Promise.all(
      invalidatedKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  }

  return useMutation<Output, ApiError, Input>({
    mutationFn,
    onSuccess: refresh,
    onError: async (error) => {
      if (isChangedSinceOpened(error)) await refresh();
    },
  });
}
