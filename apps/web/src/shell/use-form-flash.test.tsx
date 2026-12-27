import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ApiError } from '../api/client';
import { NotificationsProvider, useNotificationItems } from './notifications';
import { useFormFlash } from './use-form-flash';

function renderFlash() {
  const { result } = renderHook(
    () => ({ flash: useFormFlash('widget-form'), items: useNotificationItems() }),
    { wrapper: NotificationsProvider },
  );
  return result;
}

describe('useFormFlash', () => {
  it('should replace the failure of an earlier try with the success', () => {
    // Arrange
    const result = renderFlash();
    act(() =>
      result.current.flash.reportFailure(new Error('Name taken'), 'Failed to create widget'),
    );
    expect(result.current.items).toMatchObject([
      { type: 'error', header: 'Failed to create widget', content: 'Name taken' },
    ]);

    // Act
    act(() => result.current.flash.reportSuccess({ content: 'Created the widget.', action: 'Go' }));

    // Assert
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]).toMatchObject({
      type: 'success',
      content: 'Created the widget.',
      action: 'Go',
    });
    expect(result.current.items[0]?.header).toBeUndefined();
  });

  it('should report an operation that the emulator lacks as information', () => {
    // Arrange
    const result = renderFlash();
    const error = new ApiError(501, 'UNSUPPORTED', 'Not implemented');

    // Act
    act(() => result.current.flash.reportFailure(error, 'Failed to create widget'));

    // Assert
    expect(result.current.items).toMatchObject([
      { type: 'info', header: 'Not supported by the emulator' },
    ]);
  });
});
