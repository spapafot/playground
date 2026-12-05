/**
 * The relative time ranges of the console's metric graphs, and the period each one is graphed
 * with. Periods keep a graph at a few hundred points at most: one week at one hour is 168.
 */
export const METRIC_TIME_RANGES = [
  { id: '1h', label: '1h', ariaLabel: '1h (1 Hour)', durationMs: 3_600_000, periodSeconds: 60 },
  { id: '3h', label: '3h', ariaLabel: '3h (3 Hours)', durationMs: 10_800_000, periodSeconds: 60 },
  {
    id: '12h',
    label: '12h',
    ariaLabel: '12h (12 Hours)',
    durationMs: 43_200_000,
    periodSeconds: 300,
  },
  { id: '1d', label: '1d', ariaLabel: '1d (1 Day)', durationMs: 86_400_000, periodSeconds: 300 },
  { id: '3d', label: '3d', ariaLabel: '3d (3 Days)', durationMs: 259_200_000, periodSeconds: 900 },
  { id: '1w', label: '1w', ariaLabel: '1w (1 Week)', durationMs: 604_800_000, periodSeconds: 3600 },
] as const;

export type MetricTimeRangeId = (typeof METRIC_TIME_RANGES)[number]['id'];

export interface MetricTimeWindow {
  startTime: Date;
  endTime: Date;
  /** Period in seconds that GetMetricData should aggregate by. */
  period: number;
}

export function isMetricTimeRangeId(value: string): value is MetricTimeRangeId {
  return METRIC_TIME_RANGES.some((range) => range.id === value);
}

/** The window a relative range covers, ending now. */
export function metricTimeWindow(id: MetricTimeRangeId, now: Date = new Date()): MetricTimeWindow {
  const range = METRIC_TIME_RANGES.find((candidate) => candidate.id === id);
  if (!range) {
    throw new Error(`Unknown metric time range "${id}".`);
  }
  return {
    startTime: new Date(now.getTime() - range.durationMs),
    endTime: now,
    period: range.periodSeconds,
  };
}
