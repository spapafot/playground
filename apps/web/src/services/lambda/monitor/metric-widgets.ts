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

/** The widgets the Monitor tab and the Dashboard share, with the console's legend summaries. */
function buildCoreWidgets(metrics: readonly MetricSeries[]): MetricWidget[] {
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

/**
 * The Monitor tab's widgets. Recursive invocations is left out: the emulator does not detect
 * recursive loops, so it never records dropped invocations.
 */
export function buildMetricWidgets(metrics: readonly MetricSeries[]): MetricWidget[] {
  const ageMinimum = pointsOf(metrics, 'asyncEventAgeMinimum');
  const ageAverage = pointsOf(metrics, 'asyncEventAgeAverage');
  const ageMaximum = pointsOf(metrics, 'asyncEventAgeMaximum');
  const received = pointsOf(metrics, 'asyncEventsReceived');
  const dropped = pointsOf(metrics, 'asyncEventsDropped');
  const destinationFailures = pointsOf(metrics, 'destinationDeliveryFailures');
  const deadLetterFailures = pointsOf(metrics, 'deadLetterErrors');
  const iteratorAge = pointsOf(metrics, 'iteratorAge');
  return [
    ...buildCoreWidgets(metrics),
    {
      id: 'asyncEventAge',
      title: 'Async event age',
      unit: 'Milliseconds',
      series: [
        toSeries('asyncEventAgeMinimum', `Minimum [${summary(ageMinimum, minimum)}]`, ageMinimum),
        toSeries('asyncEventAgeAverage', `Average [${summary(ageAverage, mean)}]`, ageAverage),
        toSeries('asyncEventAgeMaximum', `Maximum [${summary(ageMaximum, maximum)}]`, ageMaximum),
      ],
    },
    {
      id: 'asyncEvents',
      title: 'Async events',
      unit: 'Count',
      series: [
        toSeries('asyncEventsReceived', `Received [sum: ${summary(received, sum)}]`, received),
        toSeries('asyncEventsDropped', `Dropped [sum: ${summary(dropped, sum)}]`, dropped),
      ],
    },
    {
      id: 'asyncDeliveryFailures',
      title: 'Async delivery failures',
      unit: 'Count',
      series: [
        toSeries(
          'destinationDeliveryFailures',
          `Destination delivery failures [sum: ${summary(destinationFailures, sum)}]`,
          destinationFailures,
        ),
        toSeries(
          'deadLetterErrors',
          `Dead letter queue failures [sum: ${summary(deadLetterFailures, sum)}]`,
          deadLetterFailures,
        ),
      ],
    },
    {
      id: 'iteratorAge',
      title: 'Iterator age',
      unit: 'Milliseconds',
      series: [toSeries('iteratorAge', `Maximum [${summary(iteratorAge, maximum)}]`, iteratorAge)],
    },
  ];
}

/** The Dashboard's account-level widgets: the shared ones plus unreserved concurrency. */
export function buildAccountWidgets(metrics: readonly MetricSeries[]): MetricWidget[] {
  const unreserved = pointsOf(metrics, 'unreservedConcurrentExecutions');
  return [
    ...buildCoreWidgets(metrics),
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
