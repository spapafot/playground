import {
  useMutation,
  useQueryClient,
  type QueryKey,
  type UseMutationResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';

/**
 * A mutation that refreshes the given queries when it succeeds. Deletes name the list key only:
 * refetching the deleted resource itself would flash "not found" before its page navigates away.
 */
export function useInvalidatingMutation<Input, Output = void>(
  mutationFn: (input: Input) => Promise<Output>,
  invalidatedKeys: readonly QueryKey[],
): UseMutationResult<Output, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Output, ApiError, Input>({
    mutationFn,
    onSuccess: async () => {
      await Promise.all(
        invalidatedKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}
