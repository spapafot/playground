import { EMPTY_VALUE } from '../../../config';
import type { LogGroupClass } from './logs-types';

export type TimeZoneMode = 'utc' | 'local';

export interface RetentionOption {
  /** Null is "Never expire". */
  days: number | null;
  label: string;
}

/** The console's retention choices; PutRetentionPolicy accepts only these periods. */
export const RETENTION_OPTIONS: ReadonlyArray<RetentionOption> = [
  { days: null, label: 'Never expire' },
  { days: 1, label: '1 day' },
  { days: 3, label: '3 days' },
  { days: 5, label: '5 days' },
  { days: 7, label: '1 week' },
  { days: 14, label: '2 weeks' },
  { days: 30, label: '1 month' },
  { days: 60, label: '2 months' },
  { days: 90, label: '3 months' },
  { days: 120, label: '4 months' },
  { days: 150, label: '5 months' },
  { days: 180, label: '6 months' },
  { days: 365, label: '12 months' },
  { days: 400, label: '13 months' },
  { days: 545, label: '18 months' },
  { days: 731, label: '2 years' },
  { days: 1096, label: '3 years' },
  { days: 1827, label: '5 years' },
  { days: 2192, label: '6 years' },
  { days: 2557, label: '7 years' },
  { days: 2922, label: '8 years' },
  { days: 3288, label: '9 years' },
  { days: 3653, label: '10 years' },
];

export const NEVER_EXPIRE_VALUE = 'never';

/** Select option values are strings; "never" stands for no retention policy. */
export function retentionToOptionValue(days: number | null): string {
  return days === null ? NEVER_EXPIRE_VALUE : String(days);
}

export function optionValueToRetention(value: string): number | null {
  return value === NEVER_EXPIRE_VALUE ? null : Number(value);
}

export function formatRetention(days: number | null): string {
  const option = RETENTION_OPTIONS.find((candidate) => candidate.days === days);
  if (option) {
    return option.label;
  }
  return `${days} days`;
}

const LOG_CLASS_LABELS: Record<LogGroupClass, string> = {
  STANDARD: 'Standard',
  // The console renamed Infrequent Access to Essentials; the emulator still uses the old name.
  INFREQUENT_ACCESS: 'Essentials',
  DELIVERY: 'Delivery',
};

export function formatLogClass(logGroupClass: string): string {
  return LOG_CLASS_LABELS[logGroupClass as LogGroupClass] ?? (logGroupClass || EMPTY_VALUE);
}

/** The classes the create page offers, as the console does. */
export const CREATE_LOG_CLASS_OPTIONS: ReadonlyArray<{ value: LogGroupClass; label: string }> = [
  { value: 'STANDARD', label: LOG_CLASS_LABELS.STANDARD },
  { value: 'INFREQUENT_ACCESS', label: LOG_CLASS_LABELS.INFREQUENT_ACCESS },
];

const BYTES_PER_KILOBYTE = 1024;
const BYTE_UNITS = ['KB', 'MB', 'GB', 'TB'];
const SIZE_DECIMALS = 2;

/** Formats like the log group details: "325 B", "130.74 KB", "8.69 MB". */
export function formatStoredBytes(bytes: number | null): string {
  if (bytes === null) {
    return EMPTY_VALUE;
  }
  if (bytes < BYTES_PER_KILOBYTE) {
    return `${bytes} B`;
  }
  let value = bytes / BYTES_PER_KILOBYTE;
  let unitIndex = 0;
  while (value >= BYTES_PER_KILOBYTE && unitIndex < BYTE_UNITS.length - 1) {
    value /= BYTES_PER_KILOBYTE;
    unitIndex += 1;
  }
  return `${value.toFixed(SIZE_DECIMALS)} ${BYTE_UNITS[unitIndex]}`;
}

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_MONTH = 30;
const DAYS_PER_YEAR = 365;

// Thresholds of the "time ago" wording the console uses ("a few seconds ago", "3 months ago").
const FEW_SECONDS_LIMIT = 45;
const ONE_MINUTE_LIMIT = 90;
const MINUTES_LIMIT = 45;
const ONE_HOUR_LIMIT = 90;
const HOURS_LIMIT = 22;
const ONE_DAY_LIMIT_HOURS = 36;
const DAYS_LIMIT = 26;
const ONE_MONTH_LIMIT_DAYS = 45;
const MONTHS_LIMIT_DAYS = 320;
const ONE_YEAR_LIMIT_DAYS = 548;

function parseDate(isoDate: string | null | undefined): Date | null {
  if (!isoDate) {
    return null;
  }
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "a few seconds ago", "a minute ago", "5 minutes ago", ..., "3 months ago", "2 years ago". */
export function formatTimeAgo(isoDate: string | null | undefined, now: Date = new Date()): string {
  const date = parseDate(isoDate);
  if (!date) {
    return EMPTY_VALUE;
  }
  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / MS_PER_SECOND));
  const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
  const hours = Math.round(minutes / MINUTES_PER_HOUR);
  const days = Math.round(hours / HOURS_PER_DAY);

  if (seconds < FEW_SECONDS_LIMIT) return 'a few seconds ago';
  if (seconds < ONE_MINUTE_LIMIT) return 'a minute ago';
  if (minutes < MINUTES_LIMIT) return `${minutes} minutes ago`;
  if (minutes < ONE_HOUR_LIMIT) return 'an hour ago';
  if (hours < HOURS_LIMIT) return `${hours} hours ago`;
  if (hours < ONE_DAY_LIMIT_HOURS) return 'a day ago';
  if (days < DAYS_LIMIT) return `${days} days ago`;
  if (days < ONE_MONTH_LIMIT_DAYS) return 'a month ago';
  if (days < MONTHS_LIMIT_DAYS) return `${Math.round(days / DAYS_PER_MONTH)} months ago`;
  if (days < ONE_YEAR_LIMIT_DAYS) return 'a year ago';
  return `${Math.round(days / DAYS_PER_YEAR)} years ago`;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

const MILLISECOND_DIGITS = 3;

/** The local offset from UTC as "+02:00". */
function formatOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation.
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absoluteMinutes / MINUTES_PER_HOUR);
  return `${sign}${padTwoDigits(hours)}:${padTwoDigits(absoluteMinutes % MINUTES_PER_HOUR)}`;
}

function formatLocalDateTime(date: Date): string {
  const day = [
    date.getFullYear(),
    padTwoDigits(date.getMonth() + 1),
    padTwoDigits(date.getDate()),
  ].join('-');
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(padTwoDigits).join(':');
  const milliseconds = String(date.getMilliseconds()).padStart(MILLISECOND_DIGITS, '0');
  return `${day}T${time}.${milliseconds}`;
}

/** Event timestamps: "2026-11-14T14:50:45.440Z" in UTC, "2026-11-14T16:50:45.440+02:00" locally. */
export function formatEventTimestamp(isoDate: string, timeZone: TimeZoneMode): string {
  const date = parseDate(isoDate);
  if (!date) {
    return EMPTY_VALUE;
  }
  if (timeZone === 'utc') {
    return date.toISOString();
  }
  return `${formatLocalDateTime(date)}${formatOffset(date)}`;
}

const DATE_LENGTH = 'YYYY-MM-DD'.length;
const TIME_LENGTH = 'HH:mm:ss'.length;

/** The stream list's "Last event time": "2026-08-10 08:55:55 (UTC)". */
export function formatLastEventTime(isoDate: string | null): string {
  const date = parseDate(isoDate);
  if (!date) {
    return EMPTY_VALUE;
  }
  // toISOString is "YYYY-MM-DDTHH:mm:ss.sssZ"; the console drops the milliseconds
  const iso = date.toISOString();
  return `${iso.slice(0, DATE_LENGTH)} ${iso.slice(DATE_LENGTH + 1, DATE_LENGTH + 1 + TIME_LENGTH)} (UTC)`;
}

const JSON_INDENT = 2;

/** Messages that are a JSON object or array are pretty-printed; others are kept as they are. */
export function formatMessageForDisplay(message: string): string {
  const trimmed = message.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return message;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return typeof parsed === 'object' && parsed !== null
      ? JSON.stringify(parsed, null, JSON_INDENT)
      : message;
  } catch {
    return message;
  }
}
