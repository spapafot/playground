import type { MutateOptions, UseMutationResult } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import type { ApiError } from '../../../api/client';

/**
 * The mutation's mutate, but a call made while an earlier one is still running is ignored.
 * A double click calls a form's submit twice before React re-renders, so the button's `loading`
 * (from isPending) comes too late; the ref is set at once and released when the call settles.
 */
export function useSubmitOnce<Result, Variables>(
  mutation: UseMutationResult<Result, ApiError, Variables>,
): (variables: Variables, options?: MutateOptions<Result, ApiError, Variables>) => void {
  const isRunningRef = useRef(false);
  const { mutate } = mutation;

  return useCallback(
    (variables, options) => {
      if (isRunningRef.current) return;
      isRunningRef.current = true;
      mutate(variables, {
        ...options,
        onSettled: (...settled) => {
          isRunningRef.current = false;
          options?.onSettled?.(...settled);
        },
      });
    },
    [mutate],
  );
}
