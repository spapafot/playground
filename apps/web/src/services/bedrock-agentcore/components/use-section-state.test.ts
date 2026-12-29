import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useSectionState } from './use-section-state';

function renderSection(startsOpen = false) {
  return renderHook(
    ({ hasError, opensWhen }) => useSectionState({ startsOpen, hasError, opensWhen }),
    { initialProps: { hasError: false, opensWhen: false } },
  );
}

describe('useSectionState', () => {
  it('should open with an error and stay open when the value is right again', () => {
    const { result, rerender } = renderSection();
    expect(result.current[0]).toBe(false);
    rerender({ hasError: true, opensWhen: false });
    expect(result.current[0]).toBe(true);
    rerender({ hasError: false, opensWhen: false });
    expect(result.current[0]).toBe(true);
  });

  it('should not close over an error', () => {
    const { result, rerender } = renderSection(true);
    rerender({ hasError: true, opensWhen: false });
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(true);
  });

  it('should open with the first entry and close when the user wants it', () => {
    const { result, rerender } = renderSection();
    rerender({ hasError: false, opensWhen: true });
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    rerender({ hasError: false, opensWhen: true });
    expect(result.current[0]).toBe(false);
  });
});
