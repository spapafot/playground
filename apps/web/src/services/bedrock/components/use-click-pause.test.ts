import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CLICK_PAUSE_MS, useClickPause } from './use-click-pause';

describe('useClickPause', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function renderPause(meaning: string) {
    return renderHook((current: string) => useClickPause(current), { initialProps: meaning });
  }

  it('should take clicks from the start', () => {
    expect(renderPause('Run').result.current).toBe(false);
  });

  it('should pause for half a second after the meaning changed', () => {
    // Arrange
    const { result, rerender } = renderPause('Run');

    // Act
    rerender('Stop');
    const isPausedAtOnce = result.current;
    act(() => vi.advanceTimersByTime(CLICK_PAUSE_MS - 1));
    const isPausedLater = result.current;
    act(() => vi.advanceTimersByTime(1));

    // Assert
    expect(isPausedAtOnce).toBe(true);
    expect(isPausedLater).toBe(true);
    expect(result.current).toBe(false);
  });

  it('should pause again when the first meaning is back within the pause', () => {
    // Arrange
    const { result, rerender } = renderPause('Run');
    rerender('Stop');
    act(() => vi.advanceTimersByTime(CLICK_PAUSE_MS - 100));

    // Act
    rerender('Run');
    act(() => vi.advanceTimersByTime(CLICK_PAUSE_MS - 100));

    // Assert
    expect(result.current).toBe(true);
  });
});
