import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../config';
import type { ExecutionStatus } from './stepfunctions-types';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MS_DIGITS = 3;

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

function parseDate(isoDate: string | null): Date | null {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDay(date: Date): string {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(padTwoDigits).join(':');
  return `${dateFormatter.format(date)}, ${time}`;
}

/** For example "(UTC+02:00)". */
function formatZone(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation
  const offset = -date.getTimezoneOffset();
  const hours = Math.floor(Math.abs(offset) / MINUTES_PER_HOUR);
  const minutes = Math.abs(offset) % MINUTES_PER_HOUR;
  return `(UTC${offset < 0 ? '-' : '+'}${padTwoDigits(hours)}:${padTwoDigits(minutes)})`;
}

/** In columns whose header names the time zone: "Dec 1, 2026, 11:00:00". */
export function formatLocalTime(isoDate: string | null): string {
  const date = parseDate(isoDate);
  return date ? formatDay(date) : EMPTY_VALUE;
}

/** "Dec 1, 2026, 10:00:00 (UTC+02:00)". */
export function formatTime(isoDate: string | null): string {
  const date = parseDate(isoDate);
  return date ? `${formatDay(date)} ${formatZone(date)}` : EMPTY_VALUE;
}

/** "Dec 1, 2026, 11:00:00.250 (UTC+02:00)", for times inside an execution. */
export function formatExactTime(isoDate: string | null): string {
  const date = parseDate(isoDate);
  if (!date) return EMPTY_VALUE;
  const milliseconds = String(date.getMilliseconds()).padStart(MS_DIGITS, '0');
  return `${formatDay(date)}.${milliseconds} ${formatZone(date)}`;
}

/** The time between two dates, or null when one of them is missing. */
export function millisecondsBetween(start: string | null, end: string | null): number | null {
  const [startDate, endDate] = [parseDate(start), parseDate(end)];
  // The times of parallel branches are not always in order
  return startDate && endDate ? Math.max(0, endDate.getTime() - startDate.getTime()) : null;
}

/** "00:00:01.500", and "0" for no time at all, as the console writes it. */
export function formatElapsed(milliseconds: number | null): string {
  if (milliseconds === null) return EMPTY_VALUE;
  if (milliseconds === 0) return '0';
  const totalSeconds = Math.floor(milliseconds / MS_PER_SECOND);
  const totalMinutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const clock = [
    Math.floor(totalMinutes / MINUTES_PER_HOUR),
    totalMinutes % MINUTES_PER_HOUR,
    totalSeconds % SECONDS_PER_MINUTE,
  ].map(padTwoDigits);
  const rest = String(Math.floor(milliseconds % MS_PER_SECOND)).padStart(MS_DIGITS, '0');
  return `${clock.join(':')}.${rest}`;
}

const TYPE_LABELS: Record<string, string> = { STANDARD: 'Standard', EXPRESS: 'Express' };

export function stateMachineTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

const STATE_MACHINE_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  DELETING: 'Deleting',
};

export function stateMachineStatusLabel(status: string): string {
  return STATE_MACHINE_STATUS_LABELS[status] ?? status;
}

interface StatusView {
  label: string;
  type: StatusIndicatorProps.Type;
}

export const EXECUTION_STATUSES: Record<ExecutionStatus, StatusView> = {
  RUNNING: { label: 'Running', type: 'in-progress' },
  SUCCEEDED: { label: 'Succeeded', type: 'success' },
  FAILED: { label: 'Failed', type: 'error' },
  TIMED_OUT: { label: 'Timed out', type: 'error' },
  ABORTED: { label: 'Aborted', type: 'stopped' },
  PENDING_REDRIVE: { label: 'Pending redrive', type: 'pending' },
};

export function executionStatusView(status: string): StatusView {
  return EXECUTION_STATUSES[status as ExecutionStatus] ?? { label: status, type: 'info' };
}

/** "Version 3: 80%, Version 2: 20%". */
export function formatRoutes(routes: ReadonlyArray<{ version: string; weight: number }>): string {
  return routes.map(({ version, weight }) => `Version ${version}: ${weight}%`).join(', ');
}
