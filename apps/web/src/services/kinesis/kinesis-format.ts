import { EMPTY_VALUE } from '../../config';
import type { CapacityMode, RecordDistribution } from './kinesis-types';

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;

export const CAPACITY_MODE_LABELS: Readonly<Record<CapacityMode, string>> = {
  ON_DEMAND: 'On-demand',
  PROVISIONED: 'Provisioned',
};

export const RECORD_DISTRIBUTION_LABELS: Readonly<Record<RecordDistribution, string>> = {
  USER_PARTITION_KEY: 'User set',
  AUTO: 'Auto',
};

/** "ACTIVE" as the console writes it: "Active". */
export function formatStatus(status: string): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function countOf(count: number, unit: string): string {
  return `${count.toLocaleString('en-US')} ${unit}${count === 1 ? '' : 's'}`;
}

/** "1 day", or "36 hours" for a period that is no number of days. */
export function formatRetention(hours: number): string {
  return hours % HOURS_PER_DAY === 0
    ? countOf(hours / HOURS_PER_DAY, 'day')
    : countOf(hours, 'hour');
}

/** "24 hours (1 day)", as on the Configuration tab. */
export function formatRetentionInFull(hours: number): string {
  const inHours = countOf(hours, 'hour');
  return hours % HOURS_PER_DAY === 0 ? `${inHours} (${formatRetention(hours)})` : inHours;
}

export function formatRecordSize(kibibytes: number | null): string {
  return kibibytes === null ? EMPTY_VALUE : `${kibibytes} KiB`;
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});
const minuteFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const secondFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** "GMT+2", "GMT+5:30", "GMT" for UTC. */
function formatOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation
  const offset = -date.getTimezoneOffset();
  if (offset === 0) return 'GMT';
  const hours = Math.floor(Math.abs(offset) / MINUTES_PER_HOUR);
  const minutes = Math.abs(offset) % MINUTES_PER_HOUR;
  const minuteText = minutes === 0 ? '' : `:${String(minutes).padStart(2, '0')}`;
  return `GMT${offset < 0 ? '-' : '+'}${hours}${minuteText}`;
}

function formatAt(isoDate: string | null, timeFormatter: Intl.DateTimeFormat): string {
  if (!isoDate) return EMPTY_VALUE;
  const date = new Date(isoDate);
  return `${dateFormatter.format(date)} at ${timeFormatter.format(date)} ${formatOffset(date)}`;
}

/** "December 1, 2026 at 09:30 GMT+2", in local time. */
export function formatStreamDate(isoDate: string | null): string {
  return formatAt(isoDate, minuteFormatter);
}

/** The same with seconds, for the arrival of a record. */
export function formatArrival(isoDate: string | null): string {
  return formatAt(isoDate, secondFormatter);
}
