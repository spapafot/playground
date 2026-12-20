import { readCustomWidget, type CustomWidgetSettings } from './custom/custom-widget';
import { readExplorerWidget, type ExplorerWidgetSettings } from './explorer/explorer-widget';
import { isObject, numberOr, stringOr, type JsonObject } from './json-values';
import { readMetricWidget, type MetricWidgetSettings } from './metric-widget';

/** CloudWatch dashboards are 24 grid columns wide. */
export const GRID_COLUMNS = 24;
export const DEFAULT_WIDGET_WIDTH = 6;
export const DEFAULT_WIDGET_HEIGHT = 6;

export interface WidgetPosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface WidgetBase extends WidgetPosition {
  /** Position in the body's widgets array: the key for editing, moving and removing. */
  index: number;
}

export interface MetricWidget extends WidgetBase, MetricWidgetSettings {
  kind: 'metric';
}

export interface TextWidget extends WidgetBase {
  kind: 'text';
  markdown: string;
}

export interface AlarmWidget extends WidgetBase {
  kind: 'alarm';
  title: string;
  /** Alarm ARNs, in the order the widget lists them. */
  alarms: string[];
}

export interface LogWidget extends WidgetBase {
  kind: 'log';
  title: string;
  /** "SOURCE '<group>' | fields ...", as the console stores it. */
  query: string;
}

export interface ExplorerWidget extends WidgetBase {
  kind: 'explorer';
  settings: ExplorerWidgetSettings;
}

export interface CustomWidget extends WidgetBase {
  kind: 'custom';
  settings: CustomWidgetSettings;
}

/** Widgets of other types: kept on save, shown as a placeholder. */
export interface UnsupportedWidget extends WidgetBase {
  kind: 'unsupported';
  type: string;
  title: string | null;
}

export type DashboardWidget =
  | MetricWidget
  | TextWidget
  | AlarmWidget
  | LogWidget
  | ExplorerWidget
  | CustomWidget
  | UnsupportedWidget;

export interface ParsedDashboard {
  widgets: DashboardWidget[];
  /** The widgets exactly as stored, so saving keeps what Playground does not understand. */
  rawWidgets: unknown[];
  /** Every other top-level field of the body (start, periodOverride, variables...). */
  otherFields: JsonObject;
}

export type DashboardParseResult =
  { ok: true; dashboard: ParsedDashboard } | { ok: false; error: string };

function parseWidget(raw: unknown, index: number, position: WidgetPosition): DashboardWidget {
  const widget = isObject(raw) ? raw : {};
  const properties = isObject(widget.properties) ? widget.properties : {};
  const base = { index, ...position };
  const type = stringOr(widget.type, 'unknown');
  if (type === 'metric') {
    return { ...base, kind: 'metric', ...readMetricWidget(properties) };
  }
  if (type === 'text') {
    return { ...base, kind: 'text', markdown: stringOr(properties.markdown, '') };
  }
  if (type === 'alarm') {
    const alarms = Array.isArray(properties.alarms) ? properties.alarms : [];
    return {
      ...base,
      kind: 'alarm',
      title: stringOr(properties.title, 'Alarm status'),
      alarms: alarms.filter((alarm): alarm is string => typeof alarm === 'string'),
    };
  }
  if (type === 'log') {
    return {
      ...base,
      kind: 'log',
      title: stringOr(properties.title, 'Logs table'),
      query: stringOr(properties.query, ''),
    };
  }
  if (type === 'explorer') {
    return { ...base, kind: 'explorer', settings: readExplorerWidget(properties) };
  }
  if (type === 'custom') {
    return { ...base, kind: 'custom', settings: readCustomWidget(properties) };
  }
  return { ...base, kind: 'unsupported', type, title: stringOr(properties.title, null) };
}

/**
 * Widgets without x and y flow left to right below the placed ones, which is close to how
 * CloudWatch places them.
 */
export function placeWidgets(rawWidgets: readonly unknown[]): WidgetPosition[] {
  const sizes = rawWidgets.map((raw) => {
    const widget = isObject(raw) ? raw : {};
    return {
      x: typeof widget.x === 'number' ? widget.x : null,
      y: typeof widget.y === 'number' ? widget.y : null,
      width: Math.min(GRID_COLUMNS, Math.max(1, numberOr(widget.width, DEFAULT_WIDGET_WIDTH))),
      height: Math.max(1, numberOr(widget.height, DEFAULT_WIDGET_HEIGHT)),
    };
  });
  let flowY = sizes.reduce(
    (bottom, size) =>
      size.x !== null && size.y !== null ? Math.max(bottom, size.y + size.height) : bottom,
    0,
  );
  let flowX = 0;
  let rowHeight = 0;
  return sizes.map((size) => {
    if (size.x !== null && size.y !== null) {
      return {
        x: Math.max(0, Math.min(size.x, GRID_COLUMNS - size.width)),
        y: Math.max(0, size.y),
        width: size.width,
        height: size.height,
      };
    }
    if (flowX + size.width > GRID_COLUMNS) {
      flowX = 0;
      flowY += rowHeight;
      rowHeight = 0;
    }
    const position = { x: flowX, y: flowY, width: size.width, height: size.height };
    flowX += size.width;
    rowHeight = Math.max(rowHeight, size.height);
    return position;
  });
}

export function parseWidgets(rawWidgets: readonly unknown[]): DashboardWidget[] {
  const positions = placeWidgets(rawWidgets);
  return rawWidgets.map((raw, index) =>
    parseWidget(raw, index, positions[index] ?? { x: 0, y: 0, width: 1, height: 1 }),
  );
}

export function parseDashboardBody(body: string): DashboardParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { ok: false, error: 'The dashboard body is not valid JSON.' };
  }
  if (!isObject(parsed)) {
    return { ok: false, error: 'The dashboard body is not a JSON object.' };
  }
  const { widgets, ...otherFields } = parsed;
  if (widgets !== undefined && !Array.isArray(widgets)) {
    return { ok: false, error: 'The "widgets" field of the dashboard body must be an array.' };
  }
  const rawWidgets: unknown[] = widgets ?? [];
  return {
    ok: true,
    dashboard: { widgets: parseWidgets(rawWidgets), rawWidgets, otherFields },
  };
}

/** The first free row below every widget, where a new widget goes. */
export function bottomRow(widgets: readonly WidgetPosition[]): number {
  return widgets.reduce((bottom, widget) => Math.max(bottom, widget.y + widget.height), 0);
}

/** The body to save: the other top-level fields, then the widgets. */
export function serializeDashboardBody(
  otherFields: JsonObject,
  rawWidgets: readonly unknown[],
): string {
  return JSON.stringify({ ...otherFields, widgets: rawWidgets });
}
