import type { BoardProps } from '@cloudscape-design/board-components/board';

import { isWidgetId, WIDGET_CATALOG, WIDGET_IDS, type WidgetId } from './widget-catalog';

const STORAGE_KEY = 'playground.consoleHomeLayout';
/** The default positions are written for the 4-column board of a wide window. */
const DEFAULT_COLUMNS = 4;

export interface WidgetData {
  widgetId: WidgetId;
  title: string;
}

export type ConsoleHomeItem = BoardProps.Item<WidgetData>;

/** What the layout keeps per widget; titles and size limits come from the catalog. */
interface StoredItem {
  id: WidgetId;
  columnSpan?: number;
  rowSpan?: number;
  columnOffset?: Record<number, number>;
}

const DEFAULT_LAYOUT: StoredItem[] = [
  { id: 'recentlyVisited', columnOffset: { [DEFAULT_COLUMNS]: 0 } },
  { id: 'resources', columnOffset: { [DEFAULT_COLUMNS]: 2 } },
  { id: 'emulatorHealth', columnOffset: { [DEFAULT_COLUMNS]: 0 } },
];

function createItem({ id, columnSpan, rowSpan, columnOffset }: StoredItem): ConsoleHomeItem {
  const widget = WIDGET_CATALOG[id];
  return {
    id,
    data: { widgetId: id, title: widget.title },
    definition: { defaultColumnSpan: widget.columnSpan, defaultRowSpan: widget.rowSpan },
    columnSpan: columnSpan ?? widget.columnSpan,
    rowSpan: rowSpan ?? widget.rowSpan,
    columnOffset,
  };
}

export function createDefaultLayout(): ConsoleHomeItem[] {
  return DEFAULT_LAYOUT.map(createItem);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function parseColumnOffset(value: unknown): Record<number, number> | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const entries = Object.entries(value).filter(
    ([columns, offset]) => isPositiveInteger(Number(columns)) && isNonNegativeInteger(offset),
  );
  return Object.fromEntries(entries.map(([columns, offset]) => [Number(columns), offset]));
}

function parseStoredItem(value: unknown): StoredItem | null {
  if (typeof value !== 'object' || value === null || !('id' in value) || !isWidgetId(value.id)) {
    return null;
  }
  const { id } = value;
  const columnSpan = 'columnSpan' in value ? value.columnSpan : undefined;
  const rowSpan = 'rowSpan' in value ? value.rowSpan : undefined;
  return {
    id,
    columnSpan: isPositiveInteger(columnSpan) ? columnSpan : undefined,
    rowSpan: isPositiveInteger(rowSpan) ? rowSpan : undefined,
    columnOffset: 'columnOffset' in value ? parseColumnOffset(value.columnOffset) : undefined,
  };
}

/**
 * Returns the saved layout, or null when there is none. Storage can be blocked or hold data
 * from another version, so unknown or repeated widgets are dropped instead of failing.
 */
export function readStoredLayout(): ConsoleHomeItem[] | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    if (!Array.isArray(parsed)) {
      return null;
    }
    const items = parsed.map(parseStoredItem).filter((item) => item !== null);
    const uniqueItems = items.filter(
      (item, index) => items.findIndex((other) => other.id === item.id) === index,
    );
    return uniqueItems.map(createItem);
  } catch {
    return null;
  }
}

export function loadLayout(): ConsoleHomeItem[] {
  return readStoredLayout() ?? createDefaultLayout();
}

export function saveLayout(items: ReadonlyArray<ConsoleHomeItem>): void {
  const stored: StoredItem[] = items.map(({ data, columnSpan, rowSpan, columnOffset }) => ({
    id: data.widgetId,
    columnSpan,
    rowSpan,
    columnOffset,
  }));
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // The layout is a convenience; Console Home works with the default one.
  }
}

export function clearStoredLayout(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is blocked.
  }
}

export function findRemovedWidgetIds(items: ReadonlyArray<ConsoleHomeItem>): WidgetId[] {
  return WIDGET_IDS.filter((widgetId) => !items.some((item) => item.data.widgetId === widgetId));
}

/** Added widgets go to the end of the board, where it finds room for their default size. */
export function appendWidgets(
  items: ReadonlyArray<ConsoleHomeItem>,
  widgetIds: ReadonlyArray<WidgetId>,
): ConsoleHomeItem[] {
  return [...items, ...widgetIds.map((id) => createItem({ id }))];
}
