import {
  METRIC_TIME_RANGES,
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';

/**
 * The time range of a CloudWatch graph: one of the console's relative ranges ("1h" to "1w"), or
 * a custom absolute range chosen under "Custom".
 */
export type GraphTimeRange =
  | { kind: 'relative'; id: MetricTimeRangeId }
  | { kind: 'absolute'; startTime: string; endTime: string };

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
/** GetMetricData returns at most 100,800 points per call; a graph needs far fewer. */
const MAX_POINTS_PER_SERIES = 1440;
/** The periods a custom range is graphed with, smallest first (all multiples of a minute). */
const CUSTOM_RANGE_PERIODS = [60, 300, 900, 3600, 21_600, 86_400] as const;
const LONGEST_PERIOD = 86_400;

export function relativeRange(id: MetricTimeRangeId): GraphTimeRange {
  return { kind: 'relative', id };
}

/** The smallest period that keeps a series of this length under the point limit. */
export function periodForDuration(durationMs: number): number {
  const durationSeconds = durationMs / MS_PER_SECOND;
  return (
    CUSTOM_RANGE_PERIODS.find((period) => durationSeconds / period <= MAX_POINTS_PER_SERIES) ??
    LONGEST_PERIOD
  );
}

/** The window the range covers; a relative range ends now. */
export function graphTimeWindow(range: GraphTimeRange, now: Date = new Date()): MetricTimeWindow {
  if (range.kind === 'relative') {
    return metricTimeWindow(range.id, now);
  }
  const startTime = new Date(range.startTime);
  const endTime = new Date(range.endTime);
  return { startTime, endTime, period: periodForDuration(endTime.getTime() - startTime.getTime()) };
}

/** Short text for a range: "3h", or the custom start and end in UTC. */
export function describeGraphTimeRange(range: GraphTimeRange): string {
  if (range.kind === 'relative') {
    return METRIC_TIME_RANGES.find((candidate) => candidate.id === range.id)?.label ?? range.id;
  }
  return `${formatUtcMinute(range.startTime)} to ${formatUtcMinute(range.endTime)} (UTC)`;
}

function formatUtcMinute(isoTime: string): string {
  return new Date(isoTime).toISOString().slice(0, 'YYYY-MM-DDThh:mm'.length).replace('T', ' ');
}

/** Whole minutes, which every period divides. */
export function isWholeMinutePeriod(period: number): boolean {
  return period % SECONDS_PER_MINUTE === 0;
}
