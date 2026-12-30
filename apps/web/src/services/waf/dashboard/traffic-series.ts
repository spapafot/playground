import type { MetricTimeWindow } from '../../../components/metric-time-range';
import type { MetricPoint, MetricSeries } from '../../../components/MetricChart';

const sumOf = (points: readonly MetricPoint[]) => points.reduce((sum, { value }) => sum + value, 0);

/** The requests of one kind over the whole time range. */
export function countRequests(series: readonly MetricSeries[], id?: string): number {
  return series
    .filter((metric) => id === undefined || metric.id === id)
    .reduce((sum, { points }) => sum + sumOf(points), 0);
}

/** One series with the values of all others added up. */
export function toTotal(series: readonly MetricSeries[]): MetricSeries {
  const values = new Map<string, number>();
  for (const { timestamp, value } of series.flatMap(({ points }) => points)) {
    values.set(timestamp, (values.get(timestamp) ?? 0) + value);
  }
  const points = [...values]
    .map(([timestamp, value]) => ({ timestamp, value }))
    .sort((first, second) => first.timestamp.localeCompare(second.timestamp));
  return { id: 'total', label: 'TOTAL', points };
}

const MS_PER_SECOND = 1000;

/**
 * The series with a zero for every period without a request. CloudWatch leaves them out, and a
 * single busy minute would then be a dot that nobody sees. A series without any request stays empty.
 */
export function withZeros(
  { points, ...series }: MetricSeries,
  { startTime, endTime, period }: MetricTimeWindow,
): MetricSeries {
  if (points.length === 0) return { ...series, points };
  const step = period * MS_PER_SECOND;
  const values = new Map(points.map(({ timestamp, value }) => [Date.parse(timestamp), value]));
  const firstStep = Math.ceil(startTime.getTime() / step) * step;
  for (let time = firstStep; time <= endTime.getTime(); time += step) {
    if (!values.has(time)) values.set(time, 0);
  }
  return {
    ...series,
    points: [...values]
      .sort(([first], [second]) => first - second)
      .map(([time, value]) => ({ timestamp: new Date(time).toISOString(), value })),
  };
}
