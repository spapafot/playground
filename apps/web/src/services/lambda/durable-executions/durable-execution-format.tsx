import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import type { DurableExecutionError, DurableExecutionEvent } from './durable-executions-api';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SUB_SECOND_DECIMALS = 2;

const STATUSES = new Map<string, [StatusIndicatorProps.Type, string]>([
  ['RUNNING', ['in-progress', 'Running']],
  ['SUCCEEDED', ['success', 'Succeeded']],
  ['FAILED', ['error', 'Failed']],
  ['TIMED_OUT', ['error', 'Timed out']],
  ['STOPPED', ['stopped', 'Stopped']],
  ['PAUSING', ['in-progress', 'Pausing']],
  ['PAUSED', ['stopped', 'Paused']],
  ['DELETING', ['in-progress', 'Deleting']],
]);

/** The statuses the list can be filtered by, in the order of an execution's life. */
export const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Any status' },
  ...['RUNNING', 'SUCCEEDED', 'FAILED', 'TIMED_OUT', 'STOPPED'].map((value) => ({
    value,
    label: STATUSES.get(value)?.[1] ?? value,
  })),
];

export function ExecutionStatus({ status }: { status: string }) {
  const [type, label] = STATUSES.get(status) ?? ['info', status];
  return <StatusIndicator type={type}>{label}</StatusIndicator>;
}

/** "850 ms", "12.35 sec", "4 min 5 sec", "2 hr 3 min"; running executions count up to now. */
export function formatExecutionDuration(
  startedAt: string | null,
  endedAt: string | null,
  now = Date.now(),
): string {
  if (!startedAt) return EMPTY_VALUE;
  const elapsedMs = (endedAt ? Date.parse(endedAt) : now) - Date.parse(startedAt);
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return EMPTY_VALUE;
  if (elapsedMs < MS_PER_SECOND) return `${Math.round(elapsedMs)} ms`;
  const seconds = elapsedMs / MS_PER_SECOND;
  if (seconds < SECONDS_PER_MINUTE) return `${seconds.toFixed(SUB_SECOND_DECIMALS)} sec`;
  const wholeSeconds = Math.floor(seconds);
  if (wholeSeconds < SECONDS_PER_HOUR) {
    return `${Math.floor(wholeSeconds / SECONDS_PER_MINUTE)} min ${wholeSeconds % SECONDS_PER_MINUTE} sec`;
  }
  const hours = Math.floor(wholeSeconds / SECONDS_PER_HOUR);
  return `${hours} hr ${Math.floor((wholeSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)} min`;
}

export function formatExecutionError(error: DurableExecutionError): string {
  return [error.type, error.message].filter(Boolean).join(': ') || EMPTY_VALUE;
}

/** "StepSucceeded" as "Step succeeded". */
export function eventTypeLabel(eventType: string): string {
  const words = eventType.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The one-line summary of an event's details for the Event history table. */
export function eventDetailsText(event: DurableExecutionEvent): string {
  const parts: string[] = [];
  if (event.waitSeconds !== null) {
    const until = event.scheduledEndAt ? ` until ${formatDateTime(event.scheduledEndAt)}` : '';
    parts.push(`${event.waitSeconds} sec${until}`);
  }
  if (event.attempt !== null) parts.push(`Attempt ${event.attempt}`);
  if (event.input !== null) parts.push(`Input: ${event.input}`);
  if (event.result !== null) parts.push(`Result: ${event.result}`);
  if (event.error) parts.push(`Error: ${formatExecutionError(event.error)}`);
  return parts.join(' | ') || EMPTY_VALUE;
}
