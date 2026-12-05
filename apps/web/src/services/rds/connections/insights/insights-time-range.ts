import type { InsightsWindow } from '../connections-types';

/** The quick picks of the Database Insights time range control, as captured. */
export const QUICK_RANGES = [
  { id: '5m', label: '5m', durationMs: 300_000 },
  { id: '30m', label: '30m', durationMs: 1_800_000 },
  { id: '3h', label: '3h', durationMs: 10_800_000 },
  { id: '12h', label: '12h', durationMs: 43_200_000 },
] as const;

export type QuickRangeId = (typeof QUICK_RANGES)[number]['id'];
export const DEFAULT_QUICK_RANGE: QuickRangeId = '3h';
export const CUSTOM_RANGE_ID = 'custom';

const MS_PER_SECOND = 1000;
const FIFTEEN_MINUTES_MS = 900_000;
const THREE_HOURS_MS = 10_800_000;
const ONE_DAY_MS = 86_400_000;
const ONE_WEEK_MS = 604_800_000;

/**
 * The Performance Insights period (1, 60, 300, 3600 or 86400 seconds) that keeps a chart at a
 * few hundred points: 5 minutes at 1 second is 300, 12 hours at 5 minutes is 144.
 */
export function periodFor(durationMs: number): number {
  if (durationMs <= FIFTEEN_MINUTES_MS) return 1;
  if (durationMs <= THREE_HOURS_MS) return 60;
  if (durationMs <= ONE_DAY_MS) return 300;
  if (durationMs <= ONE_WEEK_MS) return 3600;
  return 86_400;
}

export function quickWindow(id: QuickRangeId, endTime: Date): InsightsWindow {
  const range = QUICK_RANGES.find((candidate) => candidate.id === id) ?? QUICK_RANGES[2];
  return {
    startTime: new Date(endTime.getTime() - range.durationMs),
    endTime,
    periodSeconds: periodFor(range.durationMs),
  };
}

export function customWindow(startTime: Date, endTime: Date): InsightsWindow {
  return { startTime, endTime, periodSeconds: periodFor(endTime.getTime() - startTime.getTime()) };
}

/** Whole seconds: Performance Insights aligns windows to the period anyway. */
export function nowToTheSecond(): Date {
  return new Date(Math.floor(Date.now() / MS_PER_SECOND) * MS_PER_SECOND);
}

export function isQuickRangeId(value: string): value is QuickRangeId {
  return QUICK_RANGES.some((range) => range.id === value);
}
