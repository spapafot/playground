import type { AppLayoutProps } from '@cloudscape-design/components/app-layout';
import { useState, useSyncExternalStore } from 'react';

import { useNarrowScreen } from './use-narrow-screen';

export type SplitPanelPosition = AppLayoutProps.SplitPanelPreferences['position'];

/** What Cloudscape starts with: a third of the width, or half of the height. */
export const DEFAULT_SPLIT_PANEL_SHARE: Readonly<Record<SplitPanelPosition, number>> = {
  side: 1 / 3,
  bottom: 1 / 2,
};

function subscribeToWindowSize(onChange: () => void): () => void {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

/**
 * The size of the split panel in pixels. It follows the window until the user drags the panel, and
 * then keeps the dragged size for all panels that start with the same position and share. On a
 * narrow screen Cloudscape docks every panel at the bottom, so it gets a height there.
 *
 * @param share The part of the window that the panel takes at the start
 */
export function useSplitPanelSize(
  position: SplitPanelPosition,
  share: number,
): Required<Pick<AppLayoutProps, 'splitPanelSize' | 'onSplitPanelResize'>> {
  const [draggedSizes, setDraggedSizes] = useState<Readonly<Record<string, number>>>({});
  const isMovedToBottom = useNarrowScreen() && position === 'side';
  const shownPosition = isMovedToBottom ? 'bottom' : position;
  const shownShare = isMovedToBottom ? DEFAULT_SPLIT_PANEL_SHARE.bottom : share;
  const windowSize = useSyncExternalStore(subscribeToWindowSize, () => {
    const { clientWidth, clientHeight } = document.documentElement;
    return shownPosition === 'side' ? clientWidth : clientHeight;
  });
  const key = `${shownPosition} ${shownShare}`;
  return {
    splitPanelSize: draggedSizes[key] ?? shownShare * windowSize,
    onSplitPanelResize: ({ detail }) =>
      setDraggedSizes((current) => ({ ...current, [key]: detail.size })),
  };
}
