import AppLayoutToolbar, {
  type AppLayoutToolbarProps,
} from '@cloudscape-design/components/app-layout-toolbar';
import type { ReactNode } from 'react';

import { useSplitPanelSize, type SplitPanelPosition } from './split-panel-size';

export interface SplitPanelLayoutProps extends Omit<
  AppLayoutToolbarProps,
  'splitPanelSize' | 'onSplitPanelResize' | 'splitPanelPreferences'
> {
  splitPanelPreferences: { position: SplitPanelPosition };
  /** The part of the window that the panel takes until the user resizes it. */
  splitPanelShare: number;
  /** Renders into the split panel from here, where it stays mounted while the panel moves. */
  splitPanelContent: ReactNode;
}

/**
 * The app layout with the size of the split panel. The size has its state here and not in the
 * shell, so dragging the panel or resizing the window doesn't render the page again.
 */
export function SplitPanelLayout({
  splitPanelShare,
  splitPanelContent,
  ...layoutProps
}: SplitPanelLayoutProps) {
  const sizeProps = useSplitPanelSize(layoutProps.splitPanelPreferences.position, splitPanelShare);
  return (
    <>
      <AppLayoutToolbar {...layoutProps} {...sizeProps} />
      {splitPanelContent}
    </>
  );
}
