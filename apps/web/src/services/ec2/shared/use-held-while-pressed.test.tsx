import { act, fireEvent, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useHeldWhilePressed } from './use-held-while-pressed';

describe('useHeldWhilePressed', () => {
  it('should follow the value while no button is down', () => {
    // Arrange
    const { result, rerender } = renderHook(useHeldWhilePressed, { initialProps: 'before' });

    // Act
    rerender('after');

    // Assert
    expect(result.current).toBe('after');
  });

  it('should keep the value from the press until after the click', async () => {
    // Arrange
    const { result, rerender } = renderHook(useHeldWhilePressed, { initialProps: 'before' });
    act(() => void fireEvent.pointerDown(document.body));

    // Act
    rerender('after');
    const whilePressed = result.current;
    act(() => void fireEvent.pointerUp(document.body));
    const inTheTaskOfTheClick = result.current;

    // Assert
    expect([whilePressed, inTheTaskOfTheClick]).toEqual(['before', 'before']);
    await waitFor(() => expect(result.current).toBe('after'));
  });
});
