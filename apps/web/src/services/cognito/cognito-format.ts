import { EMPTY_VALUE } from '../../config';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 30;
const DAYS_PER_YEAR = 365;
// Where one unit gives way to the next, rounded the way relative-time libraries do
const FEW_SECONDS_LIMIT = 45;
const ONE_MINUTE_LIMIT = 90;
const MINUTES_LIMIT = 45;
const ONE_HOUR_LIMIT_MINUTES = 90;
const HOURS_LIMIT = 22;
const ONE_DAY_LIMIT_HOURS = 36;
const ONE_WEEK_LIMIT_DAYS = 11;
const ONE_MONTH_LIMIT_DAYS = 45;
const MONTHS_LIMIT_DAYS = 320;
const ONE_YEAR_LIMIT_DAYS = 548;

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function parseDate(isoDate: string | null | undefined): Date | null {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "GMT+2", "GMT+5:30", "GMT-3", "GMT" for UTC, as the Cognito console writes the offset. */
function formatGmtOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation
  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) return 'GMT';
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absoluteMinutes / MINUTES_PER_HOUR);
  const minutes = absoluteMinutes % MINUTES_PER_HOUR;
  return minutes === 0
    ? `GMT${sign}${hours}`
    : `GMT${sign}${hours}:${String(minutes).padStart(2, '0')}`;
}

/** The pool overview's format: "November 8, 2026 at 18:46 GMT+2", in local time. */
export function formatCognitoDateTime(isoDate: string | null | undefined): string {
  const date = parseDate(isoDate);
  if (!date) return EMPTY_VALUE;
  return `${dateFormatter.format(date)} at ${timeFormatter.format(date)} ${formatGmtOffset(date)}`;
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}s ago`;
}

/** The lists' format: "a few seconds ago", "5 minutes ago", "2 weeks ago", "3 months ago". */
export function formatCognitoTimeAgo(
  isoDate: string | null | undefined,
  now: Date = new Date(),
): string {
  const date = parseDate(isoDate);
  if (!date) return EMPTY_VALUE;
  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / MS_PER_SECOND));
  const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
  const hours = Math.round(minutes / MINUTES_PER_HOUR);
  const days = Math.round(hours / HOURS_PER_DAY);

  if (seconds < FEW_SECONDS_LIMIT) return 'a few seconds ago';
  if (seconds < ONE_MINUTE_LIMIT) return 'a minute ago';
  if (minutes < MINUTES_LIMIT) return plural(minutes, 'minute');
  if (minutes < ONE_HOUR_LIMIT_MINUTES) return 'an hour ago';
  if (hours < HOURS_LIMIT) return plural(hours, 'hour');
  if (hours < ONE_DAY_LIMIT_HOURS) return 'a day ago';
  if (days < DAYS_PER_WEEK) return plural(days, 'day');
  if (days < ONE_WEEK_LIMIT_DAYS) return 'a week ago';
  if (days < DAYS_PER_MONTH) return plural(Math.round(days / DAYS_PER_WEEK), 'week');
  if (days < ONE_MONTH_LIMIT_DAYS) return 'a month ago';
  if (days < MONTHS_LIMIT_DAYS) return plural(Math.round(days / DAYS_PER_MONTH), 'month');
  if (days < ONE_YEAR_LIMIT_DAYS) return 'a year ago';
  return plural(Math.round(days / DAYS_PER_YEAR), 'year');
}
