import type { MetricThreshold } from '../../../components/MetricChart';
import { DEFAULT_PERIOD_SECONDS, DEFAULT_STATISTIC } from '../metrics/metrics-format';
import type { GraphedMetric, MetricDimension } from '../metrics/metrics-types';

/** CloudWatch dashboards are 24 grid columns wide. */
export const GRID_COLUMNS = 24;
const DEFAULT_WIDGET_WIDTH = 6;
const DEFAULT_WIDGET_HEIGHT = 6;
const NEW_WIDGET_WIDTH = 12;
const REGION = 'us-east-1';
/** In a metrics row, "." repeats the value at the same position in the row above. */
const SAME_AS_ABOVE = '.';

type JsonObject = Record<string, unknown>;

export interface WidgetPosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface WidgetBase extends WidgetPosition {
  /** Position in the body's widgets array, used as the React key. */
  index: number;
}

export interface MetricWidget extends WidgetBase {
  kind: 'metric';
  title: string;
  metrics: GraphedMetric[];
  /** Labels from the rows' "label" option; undefined keeps the metric name. */
  labels: (string | undefined)[];
  thresholds: MetricThreshold[];
  /** Rows Playground cannot graph, such as metric math expressions. */
  skippedRowCount: number;
}

export interface TextWidget extends WidgetBase {
  kind: 'text';
  markdown: string;
}

/** Log, alarm, explorer and other widgets: kept on save, shown as a placeholder. */
export interface UnsupportedWidget extends WidgetBase {
  kind: 'unsupported';
  type: string;
  title: string | null;
}

export type DashboardWidget = MetricWidget | TextWidget | UnsupportedWidget;

export interface ParsedDashboard {
  widgets: DashboardWidget[];
  /** The widgets exactly as stored, so saving keeps what Playground does not understand. */
  rawWidgets: unknown[];
  /** Every other top-level field of the body (start, periodOverride, variables...). */
  otherFields: JsonObject;
}

export type DashboardParseResult =
  { ok: true; dashboard: ParsedDashboard } | { ok: false; error: string };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringOr<T>(value: unknown, fallback: T): string | T {
  return typeof value === 'string' && value !== '' ? value : fallback;
}

/** Turns one metrics row into a metric, filling "." from the row above. */
function parseMetricRow(
  row: unknown,
  previousRow: readonly unknown[],
  defaults: { stat: string; period: number },
): { metric: GraphedMetric; label: string | undefined; values: unknown[] } | null {
  if (!Array.isArray(row)) {
    return null;
  }
  const lastItem: unknown = row.at(-1);
  const options = isObject(lastItem) ? lastItem : {};
  const values = (isObject(lastItem) ? row.slice(0, -1) : row).map((value: unknown, index) =>
    value === SAME_AS_ABOVE ? previousRow[index] : value,
  );
  // An expression row is only an options object; it has no namespace or metric name
  if (values.length < 2 || !values.every((value) => typeof value === 'string')) {
    return null;
  }
  const [namespace, metricName, ...dimensionValues] = values as string[];
  const dimensions: MetricDimension[] = [];
  for (let index = 0; index + 1 < dimensionValues.length; index += 2) {
    dimensions.push({
      name: dimensionValues[index] ?? '',
      value: dimensionValues[index + 1] ?? '',
    });
  }
  return {
    metric: {
      namespace: namespace ?? '',
      metricName: metricName ?? '',
      dimensions,
      stat: stringOr(options.stat, defaults.stat),
      period: numberOr(options.period, defaults.period),
    },
    label: stringOr(options.label, undefined),
    values,
  };
}

function parseThresholds(properties: JsonObject): MetricThreshold[] {
  const annotations = isObject(properties.annotations) ? properties.annotations : {};
  const horizontal = Array.isArray(annotations.horizontal) ? annotations.horizontal : [];
  return horizontal.filter(isObject).flatMap((annotation) =>
    typeof annotation.value === 'number'
      ? [
          {
            label: stringOr(annotation.label, `Threshold ${annotation.value}`),
            value: annotation.value,
          },
        ]
      : [],
  );
}

function parseMetricWidget(base: WidgetBase, properties: JsonObject): MetricWidget {
  const defaults = {
    stat: stringOr(properties.stat, DEFAULT_STATISTIC),
    period: numberOr(properties.period, DEFAULT_PERIOD_SECONDS),
  };
  const rows = Array.isArray(properties.metrics) ? properties.metrics : [];
  const metrics: GraphedMetric[] = [];
  const labels: (string | undefined)[] = [];
  let previousRow: unknown[] = [];
  let skippedRowCount = 0;
  for (const row of rows) {
    const parsed = parseMetricRow(row, previousRow, defaults);
    if (!parsed) {
      skippedRowCount += 1;
      continue;
    }
    metrics.push(parsed.metric);
    labels.push(parsed.label);
    previousRow = parsed.values;
  }
  return {
    ...base,
    kind: 'metric',
    title: stringOr(properties.title, metrics.length === 1 ? (metrics[0]?.metricName ?? '') : ''),
    metrics,
    labels,
    thresholds: parseThresholds(properties),
    skippedRowCount,
  };
}

function parseWidget(raw: unknown, index: number, position: WidgetPosition): DashboardWidget {
  const widget = isObject(raw) ? raw : {};
  const properties = isObject(widget.properties) ? widget.properties : {};
  const base = { index, ...position };
  const type = stringOr(widget.type, 'unknown');
  if (type === 'metric') {
    return parseMetricWidget(base, properties);
  }
  if (type === 'text') {
    return { ...base, kind: 'text', markdown: stringOr(properties.markdown, '') };
  }
  return { ...base, kind: 'unsupported', type, title: stringOr(properties.title, null) };
}

/**
 * Widgets without x and y flow left to right below the placed ones, which is close to how
 * CloudWatch places them.
 */
function placeWidgets(rawWidgets: readonly unknown[]): WidgetPosition[] {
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
        x: Math.min(size.x, GRID_COLUMNS - size.width),
        y: size.y,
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
  const rawWidgets = Array.isArray(widgets) ? widgets : [];
  const positions = placeWidgets(rawWidgets);
  return {
    ok: true,
    dashboard: {
      widgets: rawWidgets.map((raw, index) =>
        parseWidget(raw, index, positions[index] ?? { x: 0, y: 0, width: 1, height: 1 }),
      ),
      rawWidgets,
      otherFields,
    },
  };
}

/** The first free row below every widget, where a new widget goes. */
export function bottomRow(widgets: readonly WidgetPosition[]): number {
  return widgets.reduce((bottom, widget) => Math.max(bottom, widget.y + widget.height), 0);
}

/** A line graph widget in the format the console saves, at the given row. */
export function createMetricWidget(
  metrics: readonly GraphedMetric[],
  title: string,
  y: number,
): JsonObject {
  return {
    type: 'metric',
    x: 0,
    y,
    width: NEW_WIDGET_WIDTH,
    height: DEFAULT_WIDGET_HEIGHT,
    properties: {
      metrics: metrics.map((metric) => [
        metric.namespace,
        metric.metricName,
        ...metric.dimensions.flatMap((dimension) => [dimension.name, dimension.value]),
        { stat: metric.stat, period: metric.period },
      ]),
      view: 'timeSeries',
      stacked: false,
      region: REGION,
      stat: DEFAULT_STATISTIC,
      period: DEFAULT_PERIOD_SECONDS,
      title,
    },
  };
}

/** The body to save: the stored widgets unchanged, then the added ones. */
export function serializeDashboard(
  dashboard: ParsedDashboard,
  addedWidgets: readonly unknown[],
): string {
  return JSON.stringify({
    ...dashboard.otherFields,
    widgets: [...dashboard.rawWidgets, ...addedWidgets],
  });
}
