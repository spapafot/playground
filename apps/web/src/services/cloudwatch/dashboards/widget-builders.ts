import { DEFAULT_PERIOD_SECONDS, DEFAULT_STATISTIC } from '../metrics/metrics-format';
import { metricKey } from '../metrics/metrics-model';
import type { GraphedMetric } from '../metrics/metrics-types';
import type { WidgetPosition } from './dashboard-body';
import { isObject, type JsonObject } from './json-values';
import { joinLogWidgetQuery } from './log-widget';
import { REGION, type GaugeRange, type MetricRow, type MetricView } from './metric-widget';

/** The widget types "Add widget" offers, in the console's order. */
export type WidgetType = MetricView | 'text' | 'alarm' | 'log' | 'explorer' | 'custom';

export interface ExpressionDraft {
  id: string;
  expression: string;
  label: string;
  /** Seconds, for Metrics Insights and data source queries; left out of the row when unset. */
  period?: number;
  /** False keeps the row off the graph ("visible": false); unset means shown. */
  visible?: boolean;
}

export interface MetricWidgetDraft {
  title: string;
  view: MetricView;
  rows: MetricRow[];
  expressions: ExpressionDraft[];
  gaugeRange: GaugeRange | null;
}

/** Sizes of new widgets in grid cells (24 columns wide). */
const NEW_WIDGET_SIZES: Readonly<Record<WidgetType, { width: number; height: number }>> = {
  line: { width: 12, height: 6 },
  stacked: { width: 12, height: 6 },
  number: { width: 12, height: 3 },
  gauge: { width: 6, height: 6 },
  bar: { width: 12, height: 6 },
  pie: { width: 6, height: 6 },
  table: { width: 12, height: 6 },
  text: { width: 12, height: 3 },
  alarm: { width: 12, height: 3 },
  log: { width: 24, height: 6 },
  explorer: { width: 24, height: 8 },
  custom: { width: 12, height: 6 },
};

const VIEW_PROPERTIES: Readonly<Record<MetricView, { view: string; stacked: boolean }>> = {
  line: { view: 'timeSeries', stacked: false },
  stacked: { view: 'timeSeries', stacked: true },
  number: { view: 'singleValue', stacked: false },
  gauge: { view: 'gauge', stacked: false },
  bar: { view: 'bar', stacked: false },
  pie: { view: 'pie', stacked: false },
  table: { view: 'table', stacked: false },
};

export function newWidgetPosition(type: WidgetType, y: number): WidgetPosition {
  return { x: 0, y, ...NEW_WIDGET_SIZES[type] };
}

/** The first "m<n>" id no row uses yet. */
function nextMetricId(takenIds: Set<string>): string {
  let number = 1;
  while (takenIds.has(`m${number}`)) number += 1;
  takenIds.add(`m${number}`);
  return `m${number}`;
}

/**
 * Rows for the metrics chosen in the metrics browser: a metric that was already on the widget
 * keeps its id, label and visibility; a new one gets the next free "m<n>" id.
 */
export function toMetricRows(
  metrics: readonly GraphedMetric[],
  current: readonly MetricRow[],
  expressionIds: readonly string[] = [],
): MetricRow[] {
  const currentByKey = new Map(current.map((row) => [metricKey(row.metric), row]));
  const keptIds = metrics.flatMap((metric) => {
    const row = currentByKey.get(metricKey(metric));
    return row ? [row.id] : [];
  });
  const takenIds = new Set([...keptIds, ...expressionIds]);
  return metrics.map((metric) => {
    const row = currentByKey.get(metricKey(metric));
    return row
      ? { ...row, metric }
      : { kind: 'metric', id: nextMetricId(takenIds), metric, label: undefined, visible: true };
  });
}

function metricRowJson(row: MetricRow, withId: boolean): unknown[] {
  const options: JsonObject = { stat: row.metric.stat, period: row.metric.period };
  if (withId) options.id = row.id;
  if (row.label) options.label = row.label;
  if (!row.visible) options.visible = false;
  return [
    row.metric.namespace,
    row.metric.metricName,
    ...row.metric.dimensions.flatMap((dimension) => [dimension.name, dimension.value]),
    options,
  ];
}

function expressionRowJson(expression: ExpressionDraft): unknown[] {
  const options: JsonObject = { expression: expression.expression.trim(), id: expression.id };
  if (expression.label.trim()) options.label = expression.label.trim();
  if (expression.period !== undefined) options.period = expression.period;
  if (expression.visible === false) options.visible = false;
  return [options];
}

/**
 * The properties of a metric widget. Editing keeps every property Playground does not change
 * (legend, axes, annotations...) from `previous`.
 */
export function buildMetricProperties(
  draft: MetricWidgetDraft,
  previous: JsonObject = {},
): JsonObject {
  const hasExpressions = draft.expressions.length > 0;
  const properties: JsonObject = {
    ...previous,
    metrics: [
      ...draft.expressions.map(expressionRowJson),
      ...draft.rows.map((row) => metricRowJson(row, hasExpressions)),
    ],
    ...VIEW_PROPERTIES[draft.view],
    region: REGION,
    stat: typeof previous.stat === 'string' ? previous.stat : DEFAULT_STATISTIC,
    period: typeof previous.period === 'number' ? previous.period : DEFAULT_PERIOD_SECONDS,
    title: draft.title,
  };
  if (draft.view === 'gauge' && draft.gaugeRange) {
    const yAxis = isObject(previous.yAxis) ? previous.yAxis : {};
    const left = isObject(yAxis.left) ? yAxis.left : {};
    properties.yAxis = { ...yAxis, left: { ...left, ...draft.gaugeRange } };
  }
  return properties;
}

export function createMetricWidgetJson(draft: MetricWidgetDraft, y: number): JsonObject {
  return {
    type: 'metric',
    ...newWidgetPosition(draft.view, y),
    properties: buildMetricProperties(draft),
  };
}

export function createTextWidgetJson(markdown: string, y: number): JsonObject {
  return { type: 'text', ...newWidgetPosition('text', y), properties: { markdown } };
}

export function createAlarmWidgetJson(title: string, alarmArns: readonly string[], y: number) {
  return {
    type: 'alarm',
    ...newWidgetPosition('alarm', y),
    properties: { title, alarms: [...alarmArns] },
  };
}

export function createLogWidgetJson(
  title: string,
  logGroupNames: readonly string[],
  queryString: string,
  y: number,
): JsonObject {
  return {
    type: 'log',
    ...newWidgetPosition('log', y),
    properties: {
      title,
      query: joinLogWidgetQuery(logGroupNames, queryString),
      region: REGION,
      view: 'table',
    },
  };
}

/** The stored widget with new properties, keeping its position and other fields. */
export function withProperties(rawWidget: unknown, properties: JsonObject): JsonObject {
  const widget = isObject(rawWidget) ? rawWidget : {};
  const previous = isObject(widget.properties) ? widget.properties : {};
  return { ...widget, properties: { ...previous, ...properties } };
}

export function widgetProperties(rawWidget: unknown): JsonObject {
  const widget = isObject(rawWidget) ? rawWidget : {};
  return isObject(widget.properties) ? widget.properties : {};
}
