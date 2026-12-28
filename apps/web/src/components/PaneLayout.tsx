import Box from '@cloudscape-design/components/box';
import PanelLayout from '@cloudscape-design/components/panel-layout';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import './pane-layout.css';
import type { PaneDisplay } from './use-panes';

const MIN_PANE_WIDTH_PX = 240;
const HALF = 0.5;

interface PaneLayoutProps {
  panel: ReactNode;
  main: ReactNode;
  /** The side of the panel. The main pane takes the width that the panel leaves. */
  panelPosition: 'side-start' | 'side-end';
  display: PaneDisplay;
  /** The width that `usePanes` gave, 0 before it is known. */
  width: number;
  onWidthChange: (width: number) => void;
  /** The part of the width that the panel starts with. */
  panelShare?: number;
  /** Names the handle between the panes, for example "Resize the Configurations panel". */
  resizeLabel: string;
}

/**
 * Two panes with a handle between them. Put it into a `.pane-frame`, or into a pane for a third one.
 * A hidden pane stays mounted, so it keeps what was typed.
 */
export function PaneLayout({
  panel,
  main,
  panelPosition,
  display,
  width,
  onWidthChange,
  panelShare = HALF,
  resizeLabel,
}: PaneLayoutProps) {
  const [chosenSize, setChosenSize] = useState<number>();
  const maxSize = Math.max(width - MIN_PANE_WIDTH_PX, MIN_PANE_WIDTH_PX);
  return (
    <PanelLayout
      resizable
      panelPosition={panelPosition}
      display={display}
      panelSize={chosenSize ?? Math.round(width * panelShare)}
      minPanelSize={MIN_PANE_WIDTH_PX}
      maxPanelSize={maxSize}
      i18nStrings={{
        resizeHandleAriaLabel: resizeLabel,
        resizeHandleTooltipText: 'Drag or select to resize',
      }}
      panelContent={panel}
      mainContent={main}
      onPanelResize={({ detail }) => setChosenSize(detail.panelSize)}
      onLayoutChange={({ detail }) => onWidthChange(detail.totalSize)}
    />
  );
}

interface PaneProps {
  title: string;
  /** Only screen readers get the title. */
  hidesTitle?: boolean;
  /** Before the title, such as the arrow that hides the pane. */
  start?: ReactNode;
  actions?: ReactNode;
  /** Stays below the content that scrolls. */
  footer?: ReactNode;
  /** A line between this pane and the one before it. */
  isDivided?: boolean;
  /** Without the line below the header. */
  isPlain?: boolean;
  /** Without space around the content, for panes inside of this one. */
  isFlush?: boolean;
  /** For a chat: how many entries it has. A new one is scrolled into view. */
  entryCount?: number;
  children: ReactNode;
}

export function Pane({
  title,
  hidesTitle = false,
  start,
  actions,
  footer,
  isDivided = false,
  isPlain = false,
  isFlush = false,
  entryCount = 0,
  children,
}: PaneProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (entryCount > 0 && bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [entryCount]);

  return (
    <section className={isDivided ? 'pane pane--divided' : 'pane'} aria-label={title}>
      <div className={isPlain ? 'pane__header pane__header--plain' : 'pane__header'}>
        {start}
        <div className="pane__title">
          {!hidesTitle && (
            <Box variant="h2" fontSize="heading-m" padding="n">
              {title}
            </Box>
          )}
        </div>
        {actions && <div className="pane__actions">{actions}</div>}
      </div>
      <div ref={bodyRef} className={isFlush ? 'pane__body pane__body--flush' : 'pane__body'}>
        {children}
      </div>
      {footer && <div className="pane__footer">{footer}</div>}
    </section>
  );
}
