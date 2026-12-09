import { ApiError } from '../../../api/client';
import type { JobStatus } from './deployments-types';

export const EMPTY_VALUE = '-';

/** The kit's StatusLabel and DeploymentCard statuses (kept here so this module stays kit-free). */
export type JobStatusTone = 'success' | 'error' | 'pending' | 'neutral';

export interface JobStatusView {
  text: string;
  tone: JobStatusTone;
}

const DEPLOYING: JobStatusView = { text: 'Deploying', tone: 'pending' };
const CANCELLED: JobStatusView = { text: 'Cancelled', tone: 'neutral' };

const JOB_STATUS_VIEWS: Readonly<Record<JobStatus, JobStatusView>> = {
  CREATED: DEPLOYING,
  PENDING: DEPLOYING,
  PROVISIONING: DEPLOYING,
  RUNNING: DEPLOYING,
  SUCCEED: { text: 'Deployed', tone: 'success' },
  FAILED: { text: 'Failed', tone: 'error' },
  CANCELLING: CANCELLED,
  CANCELLED,
};

export function jobStatusView(status: JobStatus): JobStatusView {
  return JOB_STATUS_VIEWS[status];
}

const UNFINISHED_STATUSES: ReadonlySet<JobStatus> = new Set([
  'CREATED',
  'PENDING',
  'PROVISIONING',
  'RUNNING',
  'CANCELLING',
]);

/** A job that can still change; pages poll while one is on screen. */
export function isJobUnfinished(status: JobStatus): boolean {
  return UNFINISHED_STATUSES.has(status);
}

/** How often pages refresh while a job is unfinished (the emulator finishes in about 500 ms). */
export const JOB_POLL_INTERVAL_MS = 2000;

/**
 * CreateDeployment while the branch's newest job is unfinished: the emulator answers "The last
 * job(deployment) <n> was not finished ..." and the API maps it to 409.
 */
export function isUnfinishedDeploymentError(error: unknown): boolean {
  const HTTP_CONFLICT = 409;
  return (
    error instanceof ApiError &&
    error.status === HTTP_CONFLICT &&
    /was not finished/i.test(error.message)
  );
}

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** "2 seconds", "1 minute 5 seconds"; "-" until the job has both times. */
export function formatDuration(startTime: string | null, endTime: string | null): string {
  if (!startTime || !endTime) {
    return EMPTY_VALUE;
  }
  const milliseconds = new Date(endTime).getTime() - new Date(startTime).getTime();
  if (Number.isNaN(milliseconds) || milliseconds < 0) {
    return EMPTY_VALUE;
  }
  const totalSeconds = Math.round(milliseconds / MILLISECONDS_PER_SECOND);
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  if (minutes === 0) {
    return plural(seconds, 'second');
  }
  return seconds === 0
    ? plural(minutes, 'minute')
    : `${plural(minutes, 'minute')} ${plural(seconds, 'second')}`;
}

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'numeric',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** "12/8/2026, 9:21 PM", as the console's "Started at". */
export function formatDateTime(isoDate: string | null): string {
  if (!isoDate) {
    return EMPTY_VALUE;
  }
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? EMPTY_VALUE : DATE_TIME_FORMAT.format(date);
}

const RELATIVE_TIME_FORMAT = new Intl.RelativeTimeFormat('en', { numeric: 'always' });
interface RelativeUnit {
  unit: Intl.RelativeTimeFormatUnit;
  seconds: number;
}
/** The console counts in minutes at the least: a deployment a moment ago is "0 minutes ago". */
const MINUTE_UNIT: RelativeUnit = { unit: 'minute', seconds: 60 };
const RELATIVE_UNITS: readonly RelativeUnit[] = [
  { unit: 'year', seconds: 31_536_000 },
  { unit: 'month', seconds: 2_592_000 },
  { unit: 'week', seconds: 604_800 },
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3600 },
  MINUTE_UNIT,
];

/** "16 minutes ago", as "Last update" on All apps and "Last deployment" on the overview. */
export function formatRelativeTime(isoDate: string | null, now = Date.now()): string {
  if (!isoDate) {
    return EMPTY_VALUE;
  }
  const time = new Date(isoDate).getTime();
  if (Number.isNaN(time)) {
    return EMPTY_VALUE;
  }
  const elapsedSeconds = Math.max(0, Math.round((now - time) / MILLISECONDS_PER_SECOND));
  const unit =
    RELATIVE_UNITS.find((candidate) => elapsedSeconds >= candidate.seconds) ?? MINUTE_UNIT;
  // Floor, not round: 59 seconds is still "0 minutes ago", as on the console.
  const count = Math.floor(elapsedSeconds / unit.seconds);
  return RELATIVE_TIME_FORMAT.format(count === 0 ? -0 : -count, unit.unit);
}

/** The emulator names steps "DEPLOY", "VERIFY" and "BUILD"; the console shows "Deploy". */
export function stepTitle(stepName: string): string {
  const lower = stepName.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** "Deployment 3", the console's name for a job. */
export function deploymentName(jobId: string): string {
  return `Deployment ${jobId}`;
}
