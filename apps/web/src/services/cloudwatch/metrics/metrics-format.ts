import type { SelectProps } from '@cloudscape-design/components/select';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86_400;

/** The period every new graphed metric and alarm starts with, as in the console. */
export const DEFAULT_PERIOD_SECONDS = 300;
export const DEFAULT_STATISTIC = 'Average';

/** Graph periods; GetMetricData also takes 1 to 30 seconds, which only high-resolution data has. */
export const GRAPH_PERIODS = [60, 300, 900, 3600, 21_600, 86_400] as const;
/** Alarm periods: the high-resolution ones (10, 20 and 30 seconds), then the graph periods. */
export const ALARM_PERIODS = [10, 20, 30, ...GRAPH_PERIODS] as const;

/** The statistics the console lists first; any percentile such as p99.9 can be typed too. */
export const STATISTIC_NAMES = [
  'Average',
  'Sum',
  'Minimum',
  'Maximum',
  'SampleCount',
  'p99',
  'p95',
  'p90',
  'p50',
  'p10',
] as const;

const BASIC_STATISTICS = new Set(['Average', 'Sum', 'Minimum', 'Maximum', 'SampleCount']);
const PERCENTILE_PATTERN = /^p(100|\d{1,2}(\.\d{1,2})?)$/;

export function isStatistic(value: string): boolean {
  return BASIC_STATISTICS.has(value) || PERCENTILE_PATTERN.test(value);
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** "10 seconds", "1 minute", "5 minutes", "1 hour", "1 day". */
export function formatPeriod(seconds: number): string {
  if (seconds % SECONDS_PER_DAY === 0) return plural(seconds / SECONDS_PER_DAY, 'day');
  if (seconds % SECONDS_PER_HOUR === 0) return plural(seconds / SECONDS_PER_HOUR, 'hour');
  if (seconds % SECONDS_PER_MINUTE === 0) return plural(seconds / SECONDS_PER_MINUTE, 'minute');
  return plural(seconds, 'second');
}

export function periodOptions(periods: readonly number[]): SelectProps.Option[] {
  return periods.map((seconds) => ({ value: String(seconds), label: formatPeriod(seconds) }));
}

export function periodOption(seconds: number): SelectProps.Option {
  return { value: String(seconds), label: formatPeriod(seconds) };
}

export const STATISTIC_OPTIONS: SelectProps.Option[] = STATISTIC_NAMES.map((name) => ({
  value: name,
  label: name,
}));

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** "2026-11-15 08:29:02", the console's format for the alarm and dashboard "(UTC)" columns. */
export function formatUtcDateTime(isoTime: string | null): string {
  if (!isoTime) {
    return '-';
  }
  const date = new Date(isoTime);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  const day = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  const time = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
  return `${day} ${time}`;
}
