import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ApiError } from '../../../api/client';
import { useStoredForm } from './use-stored-form';

const CHANGED = new ApiError(409, 'ChangedSinceOpened', 'Changed since opened');

function renderForm() {
  return renderHook(({ stored }) => useStoredForm(stored), {
    initialProps: { stored: { power: 'nano', scale: 1 } },
  });
}

describe('useStoredForm', () => {
  it('should show new stored values while the user has changed nothing', () => {
    const { result, rerender } = renderForm();

    rerender({ stored: { power: 'nano', scale: 3 } });

    expect(result.current.values).toEqual({ power: 'nano', scale: 3 });
    expect(result.current.isChanged).toBe(false);
  });

  it('should count only the edits of the user as changes', () => {
    const { result, rerender } = renderForm();
    act(() => result.current.change({ power: 'micro' }));

    rerender({ stored: { power: 'nano', scale: 3 } });

    expect(result.current.values.power).toBe('micro');
    expect(result.current.changes).toEqual({ power: 'micro' });
  });

  it('should show the stored values again after a save', () => {
    const { result, rerender } = renderForm();
    act(() => result.current.change({ power: 'micro' }));
    rerender({ stored: { power: 'micro', scale: 3 } });

    act(() => result.current.markSaved({ power: 'micro', scale: 1 }));

    expect(result.current.values).toEqual({ power: 'micro', scale: 3 });
    expect(result.current.isChanged).toBe(false);
  });

  it('should keep the edits and take the other new values after a refused save', () => {
    const { result, rerender } = renderForm();
    act(() => result.current.change({ power: 'micro' }));
    rerender({ stored: { power: 'small', scale: 3 } });

    act(() => {
      expect(result.current.reloadAfter(CHANGED)).toBe(true);
    });

    expect(result.current.hasConflict).toBe(true);
    expect(result.current.opened).toEqual({ power: 'small', scale: 3 });
    expect(result.current.values).toEqual({ power: 'micro', scale: 3 });
  });

  it('should drop the edits and the conflict with a reset', () => {
    const { result, rerender } = renderForm();
    act(() => result.current.change({ power: 'micro' }));
    rerender({ stored: { power: 'small', scale: 3 } });
    act(() => void result.current.reloadAfter(CHANGED));

    act(() => result.current.reset());

    expect(result.current.hasConflict).toBe(false);
    expect(result.current.values).toEqual({ power: 'small', scale: 3 });
  });

  it('should leave the form alone after any other error', () => {
    const { result } = renderForm();
    act(() => result.current.change({ power: 'micro' }));

    act(() => {
      expect(result.current.reloadAfter(new ApiError(400, 'INVALID', 'No'))).toBe(false);
    });

    expect(result.current.hasConflict).toBe(false);
    expect(result.current.values.power).toBe('micro');
  });
});
