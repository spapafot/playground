import type { MetricThreshold } from '../../../components/MetricChart';
import { DEFAULT_PERIOD_SECONDS, DEFAULT_STATISTIC } from '../metrics/metrics-format';
import { metricLabels } from '../metrics/metrics-model';
import type { GraphedMetric, MetricDataQuery, MetricDimension } from '../metrics/metrics-types';
import { isObject, numberOr, stringOr, type JsonObject } from './json-values';

/** In a metrics row, "." repeats the value at the same position in the row above. */
const SAME_AS_ABOVE = '.';
const SECONDS_PER_MINUTE = 60;
const METRICS_INSIGHTS_PATTERN = /^\s*SELECT\b/i;
export const REGION = 'us-east-1';

/** How a metric widget draws its series, from the widget's "view" and "stacked" properties. */
export type MetricView = 'line' | 'stacked' | 'number' | 'gauge' | 'bar' | 'pie' | 'table';

export interface MetricRow {
  kind: 'metric';
  id: string;
  metric: GraphedMetric;
  label: string | undefined;
  /** False for metrics that only a math expression uses ("visible": false). */
  visible: boolean;
}

/** Metric math, SEARCH() or a Metrics Insights SELECT. */
export interface ExpressionRow {
  kind: 'expression';
  id: string;
  expression: string;
  label: string | undefined;
  /** Seconds; Metrics Insights queries use the widget period when the row has none. */
  period: number | undefined;
  visible: boolean;
}

export type MetricWidgetRow = MetricRow | ExpressionRow;

export interface GaugeRange {
  min: number;
  max: number;
}

export interface MetricWidgetSettings {
  title: string;
  view: MetricView;
  rows: MetricWidgetRow[];
  thresholds: MetricThreshold[];
  /** Widget-level defaults for rows without their own statistic or period. */
  stat: string;
  period: number;
  /** Number, bar and pie widgets can show one value for the whole time range. */
  setPeriodToTimeRange: boolean;
  gaugeRange: GaugeRange | null;
  /** Rows that are neither a metric nor an expression. */
  unreadRowCount: number;
}

const VIEW_BY_PROPERTY: Readonly<Record<string, MetricView>> = {
  singleValue: 'number',
  gauge: 'gauge',
  bar: 'bar',
  pie: 'pie',
  table: 'table',
};

function readView(properties: JsonObject): MetricView {
  const view = typeof properties.view === 'string' ? VIEW_BY_PROPERTY[properties.view] : undefined;
  if (view) return view;
  return properties.stacked === true ? 'stacked' : 'line';
}

function readGaugeRange(properties: JsonObject): GaugeRange | null {
  const yAxis = isObject(properties.yAxis) ? properties.yAxis : {};
  const left = isObject(yAxis.left) ? yAxis.left : {};
  return typeof left.min === 'number' && typeof left.max === 'number' && left.min < left.max
    ? { min: left.min, max: left.max }
    : null;
}

function readThresholds(properties: JsonObject): MetricThreshold[] {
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

interface RawRow {
  values: unknown[];
  options: JsonObject;
}

function splitRow(row: unknown[], previousValues: readonly unknown[]): RawRow {
  const lastItem: unknown = row.at(-1);
  const options = isObject(lastItem) ? lastItem : {};
  const values = (isObject(lastItem) ? row.slice(0, -1) : row).map((value: unknown, index) =>
    value === SAME_AS_ABOVE ? previousValues[index] : value,
  );
  return { values, options };
}

function toDimensions(dimensionValues: readonly string[]): MetricDimension[] {
  const dimensions: MetricDimension[] = [];
  for (let index = 0; index + 1 < dimensionValues.length; index += 2) {
    dimensions.push({
      name: dimensionValues[index] ?? '',
      value: dimensionValues[index + 1] ?? '',
    });
  }
  return dimensions;
}

/** "m1", "m2"... and "e1", "e2"... for rows without an id, skipping ids other rows name. */
function implicitIdMaker(takenIds: Set<string>) {
  const counters = { m: 0, e: 0 };
  return (prefix: 'm' | 'e'): string => {
    let id: string;
    do {
      counters[prefix] += 1;
      id = `${prefix}${counters[prefix]}`;
    } while (takenIds.has(id));
    takenIds.add(id);
    return id;
  };
}

function explicitIds(rows: readonly unknown[]): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    const lastItem: unknown = Array.isArray(row) ? row.at(-1) : undefined;
    if (isObject(lastItem) && typeof lastItem.id === 'string') ids.add(lastItem.id);
  }
  return ids;
}

/** Reads a metric widget's rows, filling "." from the row above and naming rows without ids. */
export function readMetricWidget(properties: JsonObject): MetricWidgetSettings {
  const defaults = {
    stat: stringOr(properties.stat, DEFAULT_STATISTIC),
    period: numberOr(properties.period, DEFAULT_PERIOD_SECONDS),
  };
  const rows = Array.isArray(properties.metrics) ? properties.metrics : [];
  const nextId = implicitIdMaker(explicitIds(rows));
  const widgetRows: MetricWidgetRow[] = [];
  let previousValues: unknown[] = [];
  let unreadRowCount = 0;
  for (const row of rows) {
    if (!Array.isArray(row)) {
      unreadRowCount += 1;
      continue;
    }
    const { values, options } = splitRow(row, previousValues);
    const visible = options.visible !== false;
    const label = stringOr(options.label, undefined);
    const ownId = stringOr(options.id, undefined);
    if (values.length === 0 && typeof options.expression === 'string') {
      widgetRows.push({
        kind: 'expression',
        id: ownId ?? nextId('e'),
        expression: options.expression,
        label,
        period: typeof options.period === 'number' ? options.period : undefined,
        visible,
      });
      continue;
    }
    if (values.length < 2 || !values.every((value) => typeof value === 'string')) {
      unreadRowCount += 1;
      continue;
    }
    const [namespace = '', metricName = '', ...dimensionValues] = values as string[];
    widgetRows.push({
      kind: 'metric',
      id: ownId ?? nextId('m'),
      metric: {
        namespace,
        metricName,
        dimensions: toDimensions(dimensionValues),
        stat: stringOr(options.stat, defaults.stat),
        period: numberOr(options.period, defaults.period),
      },
      label,
      visible,
    });
    previousValues = values;
  }
  // A widget of one metric and no title is titled with the metric's name
  const [onlyRow] = widgetRows;
  const singleMetricName =
    widgetRows.length === 1 && onlyRow?.kind === 'metric' ? onlyRow.metric.metricName : '';
  return {
    title: stringOr(properties.title, singleMetricName),
    view: readView(properties),
    rows: widgetRows,
    thresholds: readThresholds(properties),
    stat: defaults.stat,
    period: defaults.period,
    setPeriodToTimeRange: properties.setPeriodToTimeRange === true,
    gaugeRange: readGaugeRange(properties),
    unreadRowCount,
  };
}

export function isMetricsInsightsQuery(expression: string): boolean {
  return METRICS_INSIGHTS_PATTERN.test(expression);
}

/** The views that show one value per series rather than a line over time. */
export function showsOneValuePerSeries(view: MetricView): boolean {
  return view === 'number' || view === 'gauge' || view === 'bar' || view === 'pie';
}

/** A period covering the whole range, in whole minutes as GetMetricData needs. */
export function wholeRangePeriod(startTime: Date, endTime: Date): number {
  const seconds = Math.max(1, (endTime.getTime() - startTime.getTime()) / 1000);
  return Math.ceil(seconds / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
}

/**
 * The GetMetricData queries of a widget. `rangePeriod` replaces every metric's period when the
 * widget shows one value for the whole range ("setPeriodToTimeRange").
 */
export function toMetricQueries(
  settings: Pick<MetricWidgetSettings, 'rows' | 'period'>,
  rangePeriod?: number,
): MetricDataQuery[] {
  // Rows without a label get the metrics page's labels, which tell same-named metrics apart
  const metricRows = settings.rows.filter((row): row is MetricRow => row.kind === 'metric');
  const defaultLabels = metricLabels(metricRows.map((row) => row.metric));
  const defaultLabelById = new Map(metricRows.map((row, index) => [row.id, defaultLabels[index]]));
  return settings.rows.map((row): MetricDataQuery => {
    if (row.kind === 'metric') {
      return {
        ...row.metric,
        period: rangePeriod ?? row.metric.period,
        id: row.id,
        label: row.label ?? defaultLabelById.get(row.id),
        returnData: row.visible,
      };
    }
    const isSql = isMetricsInsightsQuery(row.expression);
    return {
      id: row.id,
      expression: row.expression,
      label: row.label,
      returnData: row.visible,
      period: isSql ? (rangePeriod ?? row.period ?? settings.period) : row.period,
    };
  });
}
