import { EMPTY_VALUE } from '../config';

const MINUTES_PER_HOUR = 60;
const BYTES_PER_KIBIBYTE = 1024;

const REGION_NAMES: Record<string, string> = {
  'us-east-1': 'US East (N. Virginia)',
};

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** Returns the local offset from UTC as "+02:00". */
function formatOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation.
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absoluteMinutes / MINUTES_PER_HOUR);
  const minutes = absoluteMinutes % MINUTES_PER_HOUR;
  return `${sign}${padTwoDigits(hours)}:${padTwoDigits(minutes)}`;
}

function parseDate(isoDate: string | null | undefined): Date | null {
  if (!isoDate) {
    return null;
  }
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Formats like the S3 console: "November 14, 2026, 10:41:22 (UTC+02:00)". */
export function formatDateTime(isoDate: string | null | undefined): string {
  const date = parseDate(isoDate);
  if (!date) {
    return EMPTY_VALUE;
  }
  const time = timeFormatter.format(date);
  return `${dateFormatter.format(date)}, ${time} (UTC${formatOffset(date)})`;
}

/** Formats like the SQS console: local time to the minute, "2026-07-03T16:46+03:00". */
export function formatIsoMinute(isoDate: string | null | undefined): string {
  const date = parseDate(isoDate);
  if (!date) {
    return EMPTY_VALUE;
  }
  const day = [
    date.getFullYear(),
    padTwoDigits(date.getMonth() + 1),
    padTwoDigits(date.getDate()),
  ].join('-');
  const time = `${padTwoDigits(date.getHours())}:${padTwoDigits(date.getMinutes())}`;
  return `${day}T${time}${formatOffset(date)}`;
}

export function formatKibibytes(bytes: number): string {
  return `${bytes / BYTES_PER_KIBIBYTE} KiB`;
}

export function formatByteCount(byteCount: number): string {
  return `${byteCount} byte${byteCount === 1 ? '' : 's'}`;
}

/** Size of a text in bytes when encoded as UTF-8, which is how SQS measures messages. */
export function countUtf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** Parses a raw SQS attribute that holds a number, then formats it. */
export function formatNumericAttribute(
  value: string | undefined,
  format: (parsed: number) => string,
): string {
  if (value === undefined || value.trim() === '') {
    return EMPTY_VALUE;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? format(parsed) : EMPTY_VALUE;
}

export function formatRegion(regionCode: string): string {
  const regionName = REGION_NAMES[regionCode];
  return regionName ? `${regionName} ${regionCode}` : regionCode;
}

export function formatEnabled(value: boolean | null): string {
  if (value === null) {
    return EMPTY_VALUE;
  }
  return value ? 'Enabled' : 'Disabled';
}
