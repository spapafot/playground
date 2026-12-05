import type { MutateOptions, UseMutationResult } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { ApiError } from '../../../api/client';
import { useSubmitOnce } from './use-submit-once';

type Options = MutateOptions<string, ApiError, string>;

function fakeMutation() {
  const calls: { variables: string; options: Options | undefined }[] = [];
  const mutate = vi.fn((variables: string, options?: Options) => {
    calls.push({ variables, options });
  });
  const mutation = { mutate } as unknown as UseMutationResult<string, ApiError, string>;
  return { mutation, mutate, calls };
}

describe('useSubmitOnce', () => {
  it('should ignore a second submit while the first is still running', () => {
    // Arrange
    const { mutation, mutate } = fakeMutation();
    const { result } = renderHook(() => useSubmitOnce(mutation));

    // Act: a double click submits twice before React re-renders
    result.current('lc-ls-ip');
    result.current('lc-ls-ip');

    // Assert
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('should allow a new submit once the first has settled, and keep its own onSettled', () => {
    const { mutation, mutate, calls } = fakeMutation();
    const onSettled = vi.fn();
    const { result } = renderHook(() => useSubmitOnce(mutation));

    result.current('lc-ls-ip', { onSettled });
    // The emulator refused it (a taken name): the form stays and may submit again
    const settle = calls[0]?.options?.onSettled as unknown as (...args: unknown[]) => void;
    settle(undefined, new Error('taken'), 'lc-ls-ip', undefined);
    result.current('lc-ls-ip-2');

    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledTimes(2);
  });
});
