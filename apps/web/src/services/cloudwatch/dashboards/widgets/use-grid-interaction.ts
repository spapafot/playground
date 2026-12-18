import { useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

import { GRID_COLUMNS, type WidgetPosition } from '../dashboard-body';
import { moveBy, resizeBy } from '../widget-layout';
import { ROW_GAP_PX, ROW_HEIGHT_PX } from './grid-size';

export type InteractionKind = 'move' | 'resize';

interface Interaction {
  index: number;
  kind: InteractionKind;
  startX: number;
  startY: number;
  origin: WidgetPosition;
  preview: WidgetPosition;
}

const KEY_STEPS: Readonly<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function samePosition(first: WidgetPosition, second: WidgetPosition): boolean {
  return (
    first.x === second.x &&
    first.y === second.y &&
    first.width === second.width &&
    first.height === second.height
  );
}

function step(kind: InteractionKind, origin: WidgetPosition, columns: number, rows: number) {
  return kind === 'move' ? moveBy(origin, columns, rows) : resizeBy(origin, columns, rows);
}

/**
 * Moving and resizing widgets on the 24-column grid, with a pointer (the widget follows in whole
 * cells and lands on release) or with the arrow keys on the move and resize handles.
 */
export function useGridInteraction(
  gridRef: RefObject<HTMLDivElement | null>,
  onPositionChange: (index: number, position: WidgetPosition) => void,
) {
  const [interaction, setInteraction] = useState<Interaction | null>(null);

  function cellSteps(): { columnStep: number; rowStep: number } {
    const width = gridRef.current?.getBoundingClientRect().width ?? 0;
    const columnStep = width > 0 ? (width + ROW_GAP_PX) / GRID_COLUMNS : 1;
    return { columnStep, rowStep: ROW_HEIGHT_PX + ROW_GAP_PX };
  }

  function handlers(index: number, kind: InteractionKind, position: WidgetPosition) {
    return {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setInteraction({
          index,
          kind,
          startX: event.clientX,
          startY: event.clientY,
          origin: position,
          preview: position,
        });
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (interaction?.index !== index || interaction.kind !== kind) return;
        const { columnStep, rowStep } = cellSteps();
        const columns = Math.round((event.clientX - interaction.startX) / columnStep);
        const rows = Math.round((event.clientY - interaction.startY) / rowStep);
        const preview = step(kind, interaction.origin, columns, rows);
        if (!samePosition(preview, interaction.preview)) {
          setInteraction({ ...interaction, preview });
        }
      },
      onPointerUp: () => {
        if (interaction?.index !== index) return;
        if (!samePosition(interaction.preview, interaction.origin)) {
          onPositionChange(index, interaction.preview);
        }
        setInteraction(null);
      },
      onPointerCancel: () => setInteraction(null),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const keyStep = KEY_STEPS[event.key];
        if (!keyStep) return;
        event.preventDefault();
        const next = step(kind, position, keyStep[0], keyStep[1]);
        if (!samePosition(next, position)) onPositionChange(index, next);
      },
    };
  }

  function displayedPosition(index: number, position: WidgetPosition): WidgetPosition {
    return interaction?.index === index ? interaction.preview : position;
  }

  return { activeIndex: interaction?.index ?? null, handlers, displayedPosition };
}
