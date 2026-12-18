import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { lambdaQueryKeys } from './lambda-queries';

/**
 * A change to one function: everything cached about that function and the function list is read
 * again afterwards, also after a failure, which may have changed some of it.
 */
export function useFunctionMutation<Result, Input>(
  functionName: string,
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functions, exact: true }),
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functionScope(functionName) }),
      ]);
    },
  });
}
