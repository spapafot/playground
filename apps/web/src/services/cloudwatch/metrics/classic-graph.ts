import { isObject, type JsonObject } from '../dashboards/json-values';
import {
  isMetricsInsightsQuery,
  readMetricWidget,
  toMetricQueries,
  type MetricRow,
  type MetricView,
  type MetricWidgetRow,
} from '../dashboards/metric-widget';
import {
  nextExpressionId,
  validateMetricDraft,
  type ExpressionErrors,
} from '../dashboards/editors/metric-widget-draft';
import { buildMetricProperties, toMetricRows } from '../dashboards/widget-builders';
import { DEFAULT_PERIOD_SECONDS, isStatistic } from './metrics-format';
import type { GraphedMetric, MetricDataQuery } from './metrics-types';

/** The graph types of the Options tab: the dashboard widget views that draw several series. */
export type GraphView = Extract<MetricView, 'line' | 'stacked' | 'number' | 'bar' | 'pie'>;

export const GRAPH_VIEW_LABELS: Readonly<Record<GraphView, string>> = {
  line: 'Line',
  stacked: 'Stacked area',
  number: 'Number',
  bar: 'Bar',
  pie: 'Pie',
};

/** Playground draws the legend below the graph or hides it; Cloudscape charts can't put it beside. */
export type LegendPosition = 'bottom' | 'hidden';

export interface YAxisSettings {
  label: string;
  min: number | undefined;
  max: number | undefined;
  /** Shows the metrics' shared unit when there is no label. */
  showUnits: boolean;
}

/** Metric math, SEARCH(), a Metrics Insights query or a LAMBDA() data source query. */
export interface GraphExpression {
  id: string;
  expression: string;
  label: string;
  /** Seconds, for Metrics Insights and data source queries; math takes its metrics' periods. */
  period: number | undefined;
  visible: boolean;
}

/** Everything the Classic metrics graph shows, as its Source tab writes it. */
export interface ClassicGraph {
  /** Empty: "Untitled graph", or the metric name when one metric is graphed. */
  title: string;
  view: GraphView;
  expressions: GraphExpression[];
  rows: MetricRow[];
  yAxis: YAxisSettings;
  legend: LegendPosition;
}

export const EMPTY_GRAPH: ClassicGraph = {
  title: '',
  view: 'line',
  expressions: [],
  rows: [],
  yAxis: { label: '', min: undefined, max: undefined, showUnits: true },
  legend: 'bottom',
};

const UNTITLED_GRAPH = 'Untitled graph';
const HIGH_RESOLUTION_PERIODS = [1, 5, 10, 20, 30];
const SECONDS_PER_MINUTE = 60;
const LAMBDA_PATTERN = /^\s*LAMBDA\s*\(/i;
const JSON_INDENT = 2;

export function isGraphView(view: MetricView): view is GraphView {
  return view in GRAPH_VIEW_LABELS;
}

export function graphTitle(graph: ClassicGraph): string {
  if (graph.title.trim() !== '') return graph.title.trim();
  const [onlyRow] = graph.rows;
  return graph.rows.length === 1 && graph.expressions.length === 0 && onlyRow
    ? onlyRow.metric.metricName
    : UNTITLED_GRAPH;
}

export function graphedMetrics(graph: ClassicGraph): GraphedMetric[] {
  return graph.rows.map((row) => row.metric);
}

/** The graph after the Browse tab's selection changed: kept metrics keep their id and label. */
export function withMetrics(graph: ClassicGraph, metrics: readonly GraphedMetric[]): ClassicGraph {
  const expressionIds = graph.expressions.map((expression) => expression.id);
  return { ...graph, rows: toMetricRows(metrics, graph.rows, expressionIds) };
}

export function isLambdaQuery(expression: string): boolean {
  return LAMBDA_PATTERN.test(expression);
}

/** Metrics Insights and data source queries are sent with a period; math and SEARCH are not. */
export function takesPeriod(expression: string): boolean {
  return isMetricsInsightsQuery(expression) || isLambdaQuery(expression);
}

/** A new expression row with the next free "e<n>" id. */
export function addExpression(graph: ClassicGraph, expression: string, label = ''): ClassicGraph {
  const row: GraphExpression = {
    id: nextExpressionId(graph),
    expression,
    label,
    period: takesPeriod(expression) ? DEFAULT_PERIOD_SECONDS : undefined,
    visible: true,
  };
  return { ...graph, expressions: [...graph.expressions, row] };
}

/** Errors of each expression row, in order: an invalid or taken id, an empty expression. */
export function expressionErrors(graph: ClassicGraph): ExpressionErrors[] {
  return validateMetricDraft({ ...graph, gaugeRange: null }).expressions;
}

function hasNoErrors(errors: ExpressionErrors | undefined): boolean {
  return errors?.id === undefined && errors?.expression === undefined;
}

/**
 * The GetMetricData queries of the graph. Expression rows with errors are left out until they
 * are fixed, so one unfinished row doesn't stop the rest of the graph.
 */
export function graphQueries(graph: ClassicGraph): MetricDataQuery[] {
  const errors = expressionErrors(graph);
  const expressionRows = graph.expressions
    .filter((_expression, index) => hasNoErrors(errors[index]))
    .map((expression): MetricWidgetRow => ({
      kind: 'expression',
      id: expression.id,
      expression: expression.expression.trim(),
      label: expression.label.trim() || undefined,
      period: expression.period,
      visible: expression.visible,
    }));
  return toMetricQueries({
    rows: [...expressionRows, ...graph.rows],
    period: DEFAULT_PERIOD_SECONDS,
  });
}

function yAxisJson(yAxis: YAxisSettings): JsonObject | undefined {
  const left: JsonObject = {};
  if (yAxis.label.trim() !== '') left.label = yAxis.label.trim();
  if (yAxis.min !== undefined) left.min = yAxis.min;
  if (yAxis.max !== undefined) left.max = yAxis.max;
  if (!yAxis.showUnits) left.showUnits = false;
  return Object.keys(left).length > 0 ? { left } : undefined;
}

/** The graph as the properties of a dashboard metric widget, which the Source tab shows. */
export function graphSource(graph: ClassicGraph): string {
  const extra: JsonObject = {};
  const yAxis = yAxisJson(graph.yAxis);
  if (yAxis) extra.yAxis = yAxis;
  if (graph.legend !== 'bottom') extra.legend = { position: graph.legend };
  const properties = buildMetricProperties(
    {
      title: graph.title.trim(),
      view: graph.view,
      rows: graph.rows,
      expressions: graph.expressions,
      gaugeRange: null,
    },
    extra,
  );
  if (graph.title.trim() === '') delete properties.title;
  return JSON.stringify(properties, null, JSON_INDENT);
}

export function isGraphPeriod(period: number): boolean {
  return (
    Number.isInteger(period) &&
    period > 0 &&
    (HIGH_RESOLUTION_PERIODS.includes(period) || period % SECONDS_PER_MINUTE === 0)
  );
}

type SourceResult = { graph: ClassicGraph; error?: undefined } | { error: string };

function readYAxis(properties: JsonObject): YAxisSettings | string {
  const yAxis = isObject(properties.yAxis) ? properties.yAxis : {};
  const left = isObject(yAxis.left) ? yAxis.left : {};
  const bounds: Partial<Record<'min' | 'max', number>> = {};
  for (const bound of ['min', 'max'] as const) {
    const value = left[bound];
    if (value === undefined) continue;
    if (typeof value !== 'number') return `"yAxis.left.${bound}" must be a number.`;
    bounds[bound] = value;
  }
  if (bounds.min !== undefined && bounds.max !== undefined && bounds.min >= bounds.max) {
    return '"yAxis.left.max" must be greater than "yAxis.left.min".';
  }
  if (left.label !== undefined && typeof left.label !== 'string') {
    return '"yAxis.left.label" must be a string.';
  }
  return {
    label: typeof left.label === 'string' ? left.label : '',
    min: bounds.min,
    max: bounds.max,
    showUnits: left.showUnits !== false,
  };
}

function readLegend(properties: JsonObject): LegendPosition | string {
  const legend = isObject(properties.legend) ? properties.legend : {};
  const position = legend.position ?? 'bottom';
  return position === 'bottom' || position === 'hidden'
    ? position
    : '"legend.position" must be "bottom" or "hidden".';
}

function metricRowError(rows: readonly MetricRow[]): string | null {
  for (const [index, row] of rows.entries()) {
    const name = `Metric ${row.metric.metricName || index + 1}`;
    if (!row.metric.namespace || !row.metric.metricName) {
      return `${name} needs a namespace and a metric name.`;
    }
    if (!isStatistic(row.metric.stat)) {
      return `${name}: "${row.metric.stat}" is not a statistic. Use Average, Sum, Minimum, Maximum, SampleCount or a percentile such as p90.`;
    }
    if (!isGraphPeriod(row.metric.period)) {
      return `${name}: the period must be 1, 5, 10, 20, 30 or a multiple of 60 seconds.`;
    }
  }
  return null;
}

function idError(graph: ClassicGraph): string | null {
  const errors = expressionErrors(graph);
  const index = errors.findIndex((error) => !hasNoErrors(error));
  if (index >= 0) {
    const error = errors[index];
    const id = graph.expressions[index]?.id ?? '';
    return `Expression "${id}": ${error?.id ?? error?.expression ?? ''}`;
  }
  const metricIds = graph.rows.map((row) => row.id);
  const duplicate = metricIds.find((id, index) => metricIds.indexOf(id) !== index);
  return duplicate === undefined ? null : `Two metrics use the id "${duplicate}".`;
}

/** Reads an edited Source tab; the error says what to fix in words a user understands. */
export function readGraphSource(text: string): SourceResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'The source is not valid JSON.' };
  }
  if (!isObject(parsed) || !Array.isArray(parsed.metrics)) {
    return { error: 'The source must be a JSON object with a "metrics" list.' };
  }
  const settings = readMetricWidget(parsed);
  if (settings.unreadRowCount > 0) {
    return {
      error:
        'Each "metrics" row must be a metric (["namespace", "metric name", "dimension", "value", {options}]) or an expression ([{"expression": "...", "id": "e1"}]).',
    };
  }
  if (!isGraphView(settings.view)) {
    return {
      error: '"view" must be "timeSeries", "singleValue", "bar" or "pie".',
    };
  }
  const yAxis = readYAxis(parsed);
  if (typeof yAxis === 'string') return { error: yAxis };
  const legend = readLegend(parsed);
  if (legend !== 'bottom' && legend !== 'hidden') return { error: legend };
  const rows = settings.rows.filter((row): row is MetricRow => row.kind === 'metric');
  const graph: ClassicGraph = {
    title: typeof parsed.title === 'string' ? parsed.title : '',
    view: settings.view,
    rows,
    expressions: settings.rows.flatMap((row) =>
      row.kind === 'expression'
        ? [
            {
              id: row.id,
              expression: row.expression,
              label: row.label ?? '',
              period: row.period,
              visible: row.visible,
            },
          ]
        : [],
    ),
    yAxis,
    legend,
  };
  const badPeriod = graph.expressions.find(
    (expression) => expression.period !== undefined && !isGraphPeriod(expression.period),
  );
  if (badPeriod) {
    return {
      error: `Expression "${badPeriod.id}": the period must be 1, 5, 10, 20, 30 or a multiple of 60 seconds.`,
    };
  }
  const error = metricRowError(rows) ?? idError(graph);
  return error ? { error } : { graph };
}
