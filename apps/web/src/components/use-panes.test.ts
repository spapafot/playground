import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePanes } from './use-panes';

const MIN_WIDTH = 640;

function renderPanes(width: number) {
  const { result } = renderHook(() => usePanes(MIN_WIDTH, 'panel-only'));
  act(() => result.current.onWidthChange(width));
  return result;
}

describe('usePanes', () => {
  it('should show both panes before the width is known', () => {
    expect(renderPanes(0).current.display).toBe('all');
  });

  it('should hide a pane and bring it back from the other one', () => {
    const panes = renderPanes(1000);

    act(() => panes.current.toggle('panel'));
    expect(panes.current.display).toBe('main-only');

    act(() => panes.current.toggle('main'));
    expect(panes.current.display).toBe('all');
  });

  it('should switch between the panes when there is room for one only', () => {
    const panes = renderPanes(400);
    expect(panes.current.display).toBe('panel-only');

    act(() => panes.current.toggle('panel'));
    expect(panes.current.display).toBe('main-only');

    act(() => panes.current.toggle('main'));
    expect(panes.current.display).toBe('panel-only');
  });
});
