import type { MetricWindow } from './buckets-service.js';

/**
 * The console's relative ranges ("1h 3h 12h 1d 3d 1w") and the period each is read with, the
 * same table as the web's metricTimeWindow (DESIGN.md "Metric graphs").
 */
const METRIC_RANGES = {
  '1h': { durationMs: 3_600_000, periodSeconds: 60 },
  '3h': { durationMs: 10_800_000, periodSeconds: 60 },
  '12h': { durationMs: 43_200_000, periodSeconds: 300 },
  '1d': { durationMs: 86_400_000, periodSeconds: 300 },
  '3d': { durationMs: 259_200_000, periodSeconds: 900 },
  '1w': { durationMs: 604_800_000, periodSeconds: 3600 },
} as const;

export type MetricRangeId = keyof typeof METRIC_RANGES;

export const METRIC_RANGE_IDS = Object.keys(METRIC_RANGES) as [MetricRangeId, ...MetricRangeId[]];

/** The window a range covers, ending now. */
export function metricWindow(range: MetricRangeId, now: Date = new Date()): MetricWindow {
  const { durationMs, periodSeconds } = METRIC_RANGES[range];
  return {
    startTime: new Date(now.getTime() - durationMs),
    endTime: now,
    period: periodSeconds,
  };
}
