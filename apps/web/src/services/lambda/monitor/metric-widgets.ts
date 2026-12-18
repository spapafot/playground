import type { MetricPoint, MetricSeries } from '../../../components/MetricChart';

/** One graph of the Monitor tab: the console widget's title, y axis unit and lines. */
export interface MetricWidget {
  id: string;
  title: string;
  unit: string;
  series: MetricSeries[];
}

const PERCENT = 100;
/** What the console's legend shows for a statistic without data. */
const NO_VALUE = '--';

export function formatMetricValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function pointsOf(metrics: readonly MetricSeries[], id: string): MetricPoint[] {
  return metrics.find((metric) => metric.id === id)?.points ?? [];
}

function summary(points: readonly MetricPoint[], combine: (values: number[]) => number): string {
  return points.length === 0
    ? NO_VALUE
    : formatMetricValue(combine(points.map((point) => point.value)));
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const mean = (values: number[]) => sum(values) / values.length;
const minimum = (values: number[]) => Math.min(...values);
const maximum = (values: number[]) => Math.max(...values);

/**
 * AWS records Errors and Throttles as 0 for every period with invocations; the emulator
 * records them only when they happen. Filling the zeros back in draws the console's flat line
 * and legend ("Errors [max: 0]") instead of an empty graph.
 */
function withZeros(points: readonly MetricPoint[], invocations: readonly MetricPoint[]) {
  const byTimestamp = new Map(invocations.map((point) => [point.timestamp, 0]));
  for (const point of points) byTimestamp.set(point.timestamp, point.value);
  return [...byTimestamp]
    .map(([timestamp, value]) => ({ timestamp, value }))
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
}

/** The console's success rate: 100 - 100 * errors / max(errors, invocations), per period. */
function successRate(errors: readonly MetricPoint[], invocations: readonly MetricPoint[]) {
  const errorsByTimestamp = new Map(errors.map((point) => [point.timestamp, point.value]));
  return invocations
    .map((point) => {
      const errorCount = errorsByTimestamp.get(point.timestamp) ?? 0;
      const attempts = Math.max(errorCount, point.value);
      return { timestamp: point.timestamp, value: PERCENT - (PERCENT * errorCount) / attempts };
    })
    .filter((point) => Number.isFinite(point.value));
}

function toSeries(id: string, label: string, points: MetricPoint[]): MetricSeries {
  return { id, label, points };
}

/** Turns the API's metric series into the console's widgets, with its legend summaries. */
export function buildMetricWidgets(metrics: readonly MetricSeries[]): MetricWidget[] {
  const invocations = pointsOf(metrics, 'invocations');
  const durationMinimum = pointsOf(metrics, 'durationMinimum');
  const durationAverage = pointsOf(metrics, 'durationAverage');
  const durationMaximum = pointsOf(metrics, 'durationMaximum');
  const errors = withZeros(pointsOf(metrics, 'errors'), invocations);
  const throttles = withZeros(pointsOf(metrics, 'throttles'), invocations);
  const concurrentExecutions = pointsOf(metrics, 'concurrentExecutions');
  const rates = successRate(errors, invocations);

  return [
    {
      id: 'invocations',
      title: 'Invocations',
      unit: 'Count',
      series: [
        toSeries('invocations', `Invocations [sum: ${summary(invocations, sum)}]`, invocations),
      ],
    },
    {
      id: 'duration',
      title: 'Duration',
      unit: 'Milliseconds',
      series: [
        toSeries(
          'durationMinimum',
          `Minimum [${summary(durationMinimum, minimum)}]`,
          durationMinimum,
        ),
        toSeries('durationAverage', `Average [${summary(durationAverage, mean)}]`, durationAverage),
        toSeries(
          'durationMaximum',
          `Maximum [${summary(durationMaximum, maximum)}]`,
          durationMaximum,
        ),
      ],
    },
    {
      id: 'errors',
      title: 'Error count and success rate',
      unit: 'Count',
      series: [
        toSeries('errors', `Errors [max: ${summary(errors, maximum)}]`, errors),
        // The console keeps the % sign without data too: "Success rate [min: --%]"
        toSeries('successRate', `Success rate [min: ${summary(rates, minimum)}%]`, rates),
      ],
    },
    {
      id: 'throttles',
      title: 'Throttles',
      unit: 'Count',
      series: [toSeries('throttles', `Throttles [max: ${summary(throttles, maximum)}]`, throttles)],
    },
    {
      id: 'concurrentExecutions',
      title: 'Total concurrent executions',
      unit: 'Count',
      series: [
        toSeries(
          'concurrentExecutions',
          `Concurrent executions [max: ${summary(concurrentExecutions, maximum)}]`,
          concurrentExecutions,
        ),
      ],
    },
  ];
}

/** The Dashboard's account-level widgets: the Monitor tab's plus unreserved concurrency. */
export function buildAccountWidgets(metrics: readonly MetricSeries[]): MetricWidget[] {
  const unreserved = pointsOf(metrics, 'unreservedConcurrentExecutions');
  return [
    ...buildMetricWidgets(metrics),
    {
      id: 'unreservedConcurrentExecutions',
      title: 'Unreserved concurrent executions',
      unit: 'Count',
      series: [
        toSeries(
          'unreservedConcurrentExecutions',
          `Unreserved concurrent executions [max: ${summary(unreserved, maximum)}]`,
          unreserved,
        ),
      ],
    },
  ];
}
