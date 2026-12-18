import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Icon from '@cloudscape-design/components/icon';
import { useRef, type CSSProperties } from 'react';

import type { GraphTimeRange } from '../time-range/graph-time-range';
import type { DashboardWidget, WidgetPosition } from './dashboard-body';
import { useGridInteraction } from './widgets/use-grid-interaction';
import { WidgetBody, widgetTitle } from './widgets/WidgetBody';

import './dashboards.css';

export type WidgetAction = 'edit' | 'edit-source' | 'duplicate' | 'delete';

const WIDGET_ACTION_ITEMS: { id: WidgetAction; text: string }[] = [
  { id: 'edit', text: 'Edit' },
  { id: 'edit-source', text: 'Edit source' },
  { id: 'duplicate', text: 'Duplicate' },
  { id: 'delete', text: 'Delete' },
];

function isWidgetAction(id: string): id is WidgetAction {
  return WIDGET_ACTION_ITEMS.some((item) => item.id === id);
}

function gridStyle(position: WidgetPosition): CSSProperties {
  return {
    gridColumn: `${position.x + 1} / span ${position.width}`,
    gridRow: `${position.y + 1} / span ${position.height}`,
  };
}

function describePosition(position: WidgetPosition): string {
  return `Column ${position.x + 1}, row ${position.y + 1}, ${position.width} by ${position.height}`;
}

interface DashboardGridProps {
  widgets: readonly DashboardWidget[];
  range: GraphTimeRange;
  /** Without it the grid is read-only (the Overview's default dashboard). */
  onPositionChange?: (index: number, position: WidgetPosition) => void;
  onWidgetAction?: (action: WidgetAction, index: number) => void;
}

/**
 * The dashboard's 24-column grid, each widget at its x, y, width and height. When editable, each
 * widget has a move handle, a resize corner (both also work with the arrow keys) and a menu.
 */
export function DashboardGrid({
  widgets,
  range,
  onPositionChange,
  onWidgetAction,
}: DashboardGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const interaction = useGridInteraction(gridRef, (index, position) =>
    onPositionChange?.(index, position),
  );
  const isEditable = onPositionChange !== undefined;

  return (
    <div ref={gridRef} className="lc-cw-dashboard-grid" role="list" aria-label="Dashboard widgets">
      {widgets.map((widget) => {
        const position = interaction.displayedPosition(widget.index, widget);
        const title = widgetTitle(widget);
        const isActive = interaction.activeIndex === widget.index;
        return (
          <div
            key={widget.index}
            role="listitem"
            aria-label={title}
            className={`lc-cw-dashboard-cell${isActive ? ' lc-cw-dashboard-cell-active' : ''}`}
            style={gridStyle(position)}
          >
            <Container
              fitHeight
              header={
                // Text widgets have no title bar, as in the console
                widget.kind === 'text' ? undefined : (
                  <Header variant="h3">
                    <span className={isEditable ? 'lc-cw-widget-title-editable' : undefined}>
                      {title}
                    </span>
                  </Header>
                )
              }
            >
              <WidgetBody widget={widget} range={range} height={position.height} />
            </Container>
            {isEditable && (
              <>
                <div className="lc-cw-widget-toolbar">
                  <button
                    type="button"
                    className="lc-cw-widget-handle lc-cw-widget-move"
                    aria-label={`Move ${title}`}
                    title={`${describePosition(position)}. Drag or use the arrow keys to move.`}
                    {...interaction.handlers(widget.index, 'move', widget)}
                  >
                    <Icon name="drag-indicator" />
                  </button>
                  <ButtonDropdown
                    variant="icon"
                    ariaLabel={`Actions for ${title}`}
                    items={WIDGET_ACTION_ITEMS}
                    expandToViewport
                    onItemClick={({ detail }) => {
                      if (isWidgetAction(detail.id)) onWidgetAction?.(detail.id, widget.index);
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="lc-cw-widget-handle lc-cw-widget-resize"
                  aria-label={`Resize ${title}`}
                  title={`${describePosition(position)}. Drag or use the arrow keys to resize.`}
                  {...interaction.handlers(widget.index, 'resize', widget)}
                >
                  <Icon name="resize-area" />
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
