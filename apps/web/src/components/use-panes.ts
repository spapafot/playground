import { useCallback, useState } from 'react';

export type PaneDisplay = 'all' | 'panel-only' | 'main-only';

export interface Panes {
  display: PaneDisplay;
  /** 0 until the browser has measured the layout. */
  width: number;
  onWidthChange: (width: number) => void;
  /** Hides a pane. When it is the only one, the other pane comes back. */
  toggle: (pane: 'panel' | 'main') => void;
}

/**
 * Which panes of a `PaneLayout` are shown. A layout below `minWidth` has room for one pane only and
 * starts with `narrowDisplay`.
 */
export function usePanes(minWidth: number, narrowDisplay: Exclude<PaneDisplay, 'all'>): Panes {
  const [choice, setChoice] = useState<PaneDisplay>('all');
  const [width, setWidth] = useState(0);
  const isNarrow = width > 0 && width < minWidth;
  const display = isNarrow && choice === 'all' ? narrowDisplay : choice;

  function toggle(pane: 'panel' | 'main'): void {
    const onlyThis = pane === 'panel' ? 'panel-only' : 'main-only';
    const onlyOther = pane === 'panel' ? 'main-only' : 'panel-only';
    setChoice(display === onlyThis && !isNarrow ? 'all' : onlyOther);
  }

  return { display, width, onWidthChange: useCallback(setWidth, [setWidth]), toggle };
}
