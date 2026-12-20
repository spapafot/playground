import { GRID_COLUMNS, type WidgetPosition } from './dashboard-body';

/** CloudWatch widgets are at least 1 by 1 cells; the grid has no bottom. */
const MIN_SIZE = 1;
/** Beyond this a widget is taller than any screen; CloudWatch caps heights at 1000 too. */
const MAX_HEIGHT = 1000;

/** Keeps a widget inside the 24 columns and below the top edge. */
export function clampPosition(position: WidgetPosition): WidgetPosition {
  const width = Math.min(GRID_COLUMNS, Math.max(MIN_SIZE, Math.round(position.width)));
  const height = Math.min(MAX_HEIGHT, Math.max(MIN_SIZE, Math.round(position.height)));
  return {
    x: Math.min(GRID_COLUMNS - width, Math.max(0, Math.round(position.x))),
    y: Math.max(0, Math.round(position.y)),
    width,
    height,
  };
}

export function moveBy(position: WidgetPosition, columns: number, rows: number): WidgetPosition {
  return clampPosition({ ...position, x: position.x + columns, y: position.y + rows });
}

export function resizeBy(position: WidgetPosition, columns: number, rows: number): WidgetPosition {
  const width = Math.min(GRID_COLUMNS - position.x, position.width + columns);
  return clampPosition({ ...position, width, height: position.height + rows });
}

export function overlaps(first: WidgetPosition, second: WidgetPosition): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

/**
 * The layout after one widget moved or changed size: that widget stays where it was put, and
 * every widget it now covers is pushed down below it, as the CloudWatch grid does. Widgets are
 * settled top to bottom, so a pushed widget can push the ones below it in turn.
 */
export function settleLayout(
  positions: readonly WidgetPosition[],
  fixedIndex: number,
): WidgetPosition[] {
  const result = positions.map((position) => ({ ...position }));
  const fixed = result[fixedIndex];
  if (!fixed) return result;
  const placed: WidgetPosition[] = [fixed];
  const order = result
    .map((position, index) => ({ position, index }))
    .filter(({ index }) => index !== fixedIndex)
    .sort(
      (first, second) =>
        first.position.y - second.position.y || first.position.x - second.position.x,
    );
  for (const { position } of order) {
    let blocker = placed.find((other) => overlaps(position, other));
    while (blocker) {
      position.y = blocker.y + blocker.height;
      blocker = placed.find((other) => overlaps(position, other));
    }
    placed.push(position);
  }
  return result;
}
