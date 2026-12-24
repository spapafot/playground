/** What the console shows for a missing value. */
export const MISSING_VALUE = '-';

const BYTES_PER_GIB = 1024 ** 3;
const SECOND_MS = 1000;
const MINUTE_SECONDS = 60;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;
const MONTH_MINUTES = 30 * DAY_MINUTES;
const YEAR_MINUTES = 365 * DAY_MINUTES;

type DateInput = string | number | Date | null | undefined;

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateParts(
  date: Date,
  options: Intl.DateTimeFormatOptions,
  timeZone: string | undefined,
): Record<string, string> {
  // en-US gives the console's English month and weekday names; h23 avoids "24:00" at midnight
  const parts = new Intl.DateTimeFormat('en-US', {
    ...options,
    timeZone,
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

/**
 * The lists' date format, for example "2026/11/14 19:57 GMT+2". Times are in the browser's
 * time zone; pass timeZone to fix it (tests).
 */
export function formatListDate(value: DateInput, timeZone?: string): string {
  const date = toDate(value);
  if (!date) return MISSING_VALUE;
  const parts = dateParts(
    date,
    {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'shortOffset',
    },
    timeZone,
  );
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute} ${parts.timeZoneName}`;
}

/** "+0200" from Intl's "GMT+02:00"; Intl writes UTC itself as plain "GMT". */
function compactOffset(longOffset: string | undefined): string {
  const offset = (longOffset ?? '').replace('GMT', '').replace(':', '');
  return offset || '+0000';
}

/**
 * The detail pages' date format, the browser's own date text:
 * "Sat Nov 14 2026 19:57:27 GMT+0200 (Eastern European Standard Time)". The zone name follows
 * the browser's locale, as Date.prototype.toString does.
 */
export function formatDetailDate(value: DateInput, timeZone?: string): string {
  const date = toDate(value);
  if (!date) return MISSING_VALUE;
  const parts = dateParts(
    date,
    {
      weekday: 'short',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'longOffset',
    },
    timeZone,
  );
  const zoneName = new Intl.DateTimeFormat(undefined, { timeZone, timeZoneName: 'long' })
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value;
  const time = `${parts.hour}:${parts.minute}:${parts.second}`;
  const offset = `GMT${compactOffset(parts.timeZoneName)}`;
  const text = `${parts.weekday} ${parts.month} ${parts.day} ${parts.year} ${time} ${offset}`;
  return zoneName ? `${text} (${zoneName})` : text;
}

/** "1 target", "2 targets": for words that only take an s. */
export function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/**
 * How long ago, in the console's words: "less than a minute", "1 minute", "3 minutes",
 * "about 2 hours", "5 days". Future times count as "less than a minute".
 */
export function formatElapsedTime(value: DateInput, now: number = Date.now()): string {
  const date = toDate(value);
  if (!date) return MISSING_VALUE;
  const seconds = Math.max(0, (now - date.getTime()) / SECOND_MS);
  const minutes = Math.round(seconds / MINUTE_SECONDS);
  if (seconds < 30) return 'less than a minute';
  if (minutes < 45) return plural(Math.max(1, minutes), 'minute');
  if (minutes < 90) return 'about 1 hour';
  if (minutes < DAY_MINUTES) return `about ${plural(Math.round(minutes / HOUR_MINUTES), 'hour')}`;
  if (minutes < 42 * HOUR_MINUTES) return '1 day';
  if (minutes < MONTH_MINUTES) return plural(Math.round(minutes / DAY_MINUTES), 'day');
  if (minutes < YEAR_MINUTES) return plural(Math.round(minutes / MONTH_MINUTES), 'month');
  return plural(Math.floor(minutes / YEAR_MINUTES), 'year');
}

/** "Sat Nov 14 2026 19:57:27 GMT+0200 (...) (3 minutes)", as on the instance Launch time. */
export function formatDetailDateWithAge(
  value: DateInput,
  now: number = Date.now(),
  timeZone?: string,
): string {
  const text = formatDetailDate(value, timeZone);
  return text === MISSING_VALUE ? text : `${text} (${formatElapsedTime(value, now)})`;
}

/** "-" for null, undefined and empty text; numbers and booleans as text. */
export function formatValue(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === '') return MISSING_VALUE;
  return String(value);
}

export function bytesToGiB(bytes: number): number {
  return bytes / BYTES_PER_GIB;
}

/** "8 GiB" for a size the API gives in GiB, as volume sizes are; "-" when missing. */
export function formatGiB(sizeGiB: number | null | undefined): string {
  if (sizeGiB === null || sizeGiB === undefined || Number.isNaN(sizeGiB)) return MISSING_VALUE;
  return `${Number.isInteger(sizeGiB) ? sizeGiB : Number(sizeGiB.toFixed(2))} GiB`;
}

/** The console capitalises EC2 states: "running" is "Running", "in-use" is "In-use". */
export function formatStateLabel(state: string | null | undefined): string {
  if (!state) return MISSING_VALUE;
  return `${state.charAt(0).toUpperCase()}${state.slice(1)}`;
}
