import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSplitPanelSize, type SplitPanelPosition } from './split-panel-size';
import { NARROW_SCREEN_QUERY } from './use-narrow-screen';

let windowWidth = 0;

function resizeWindow(width: number): void {
  windowWidth = width;
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

interface Panel {
  position: SplitPanelPosition;
  share: number;
}

function renderSize(panel: Panel) {
  const hook = renderHook(({ position, share }: Panel) => useSplitPanelSize(position, share), {
    initialProps: panel,
  });
  return {
    show: (nextPanel: Panel) => hook.rerender(nextPanel),
    drag: (size: number) =>
      act(() => {
        hook.result.current.onSplitPanelResize(
          new CustomEvent('resize', { detail: { size } }) as never,
        );
      }),
    getSize: () => hook.result.current.splitPanelSize,
  };
}

const HALF: Panel = { position: 'side', share: 0.5 };
const THIRD: Panel = { position: 'side', share: 1 / 3 };

describe('useSplitPanelSize', () => {
  beforeEach(() => {
    windowWidth = 1500;
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockImplementation(() => windowWidth);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(900);
  });

  it('should take its part of the width at the side and of the height at the bottom', () => {
    expect(renderSize(HALF).getSize()).toBe(750);
    expect(renderSize({ position: 'bottom', share: 0.5 }).getSize()).toBe(450);
  });

  it('should take half of the height on a narrow screen, where the panel is at the bottom', () => {
    // Arrange
    windowWidth = 390;
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === NARROW_SCREEN_QUERY,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));

    // Act
    const panel = renderSize(THIRD);

    // Assert
    expect(panel.getSize()).toBe(450);
  });

  it('should follow the window until the user drags the panel', () => {
    // Arrange
    const panel = renderSize(HALF);

    // Act
    resizeWindow(1200);
    const afterResize = panel.getSize();
    panel.drag(640);
    resizeWindow(1800);

    // Assert
    expect([afterResize, panel.getSize()]).toEqual([600, 640]);
  });

  it('should keep the dragged size for the next panel of the same kind only', () => {
    // Arrange
    const panel = renderSize(HALF);
    panel.drag(640);

    // Act
    panel.show(THIRD);
    const otherKind = panel.getSize();
    panel.show(HALF);

    // Assert
    expect([otherKind, panel.getSize()]).toEqual([500, 640]);
  });
});
