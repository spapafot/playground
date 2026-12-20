import { bottomRow, placeWidgets, type WidgetPosition } from './dashboard-body';
import { isObject, type JsonObject } from './json-values';
import { clampPosition, settleLayout } from './widget-layout';

/**
 * Edits on the stored widgets. Each returns a new array and leaves every field it does not
 * change as it was, so widgets Playground cannot show survive a save.
 */

function withPosition(rawWidget: unknown, position: WidgetPosition): JsonObject {
  const widget = isObject(rawWidget) ? rawWidget : {};
  return { ...widget, ...position };
}

function samePosition(rawWidget: unknown, position: WidgetPosition): boolean {
  return (
    isObject(rawWidget) &&
    rawWidget.x === position.x &&
    rawWidget.y === position.y &&
    rawWidget.width === position.width &&
    rawWidget.height === position.height
  );
}

/**
 * Puts one widget at a new position and pushes the widgets it covers down. Every widget gets an
 * explicit position, since a widget that flowed into place could move once another one moves.
 */
export function placeWidget(
  rawWidgets: readonly unknown[],
  index: number,
  position: WidgetPosition,
): unknown[] {
  const positions = placeWidgets(rawWidgets);
  if (index < 0 || index >= positions.length) return [...rawWidgets];
  positions[index] = clampPosition(position);
  const settled = settleLayout(positions, index);
  return rawWidgets.map((raw, rawIndex) => {
    const next = settled[rawIndex];
    return next && !samePosition(raw, next) ? withPosition(raw, next) : raw;
  });
}

export function removeWidget(rawWidgets: readonly unknown[], index: number): unknown[] {
  return rawWidgets.filter((_, rawIndex) => rawIndex !== index);
}

export function replaceWidget(
  rawWidgets: readonly unknown[],
  index: number,
  rawWidget: unknown,
): unknown[] {
  return rawWidgets.map((raw, rawIndex) => (rawIndex === index ? rawWidget : raw));
}

/** A copy of the widget at the same column, below every other widget. */
export function duplicateWidget(rawWidgets: readonly unknown[], index: number): unknown[] {
  const positions = placeWidgets(rawWidgets);
  const source = positions[index];
  if (!source) return [...rawWidgets];
  const copy: unknown = structuredClone(rawWidgets[index]);
  return [...rawWidgets, withPosition(copy, { ...source, y: bottomRow(positions) })];
}

/** Appends a widget that already has its position (builders place new widgets at the bottom). */
export function appendWidget(rawWidgets: readonly unknown[], rawWidget: unknown): unknown[] {
  return [...rawWidgets, rawWidget];
}

export function nextWidgetRow(rawWidgets: readonly unknown[]): number {
  return bottomRow(placeWidgets(rawWidgets));
}
