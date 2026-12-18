import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import type { BatchJobDetail, BatchJobStatus, BatchJobSummary } from './batch-jobs-types';

const PERCENT = 100;
const FINISHED_STATUSES: readonly BatchJobStatus[] = ['Complete', 'Failed', 'Cancelled'];

const OPERATION_LABELS: Record<string, string> = {
  S3PutObjectCopy: 'Copy',
  LambdaInvoke: 'Invoke AWS Lambda function',
  S3PutObjectTagging: 'Replace all object tags',
  S3DeleteObjectTagging: 'Delete all object tags',
  S3PutObjectAcl: 'Replace access control list (ACL)',
  S3InitiateRestoreObject: 'Restore',
  S3PutObjectRetention: 'Object Lock retention',
  S3PutObjectLegalHold: 'Object Lock legal hold',
  S3ReplicateObject: 'Replicate',
};

const STATUS_TYPES: Partial<Record<BatchJobStatus, StatusIndicatorProps.Type>> = {
  Complete: 'success',
  Failed: 'error',
  Failing: 'error',
  Cancelled: 'stopped',
  Suspended: 'pending',
  Paused: 'pending',
};

export function isFinished(status: BatchJobStatus): boolean {
  return FINISHED_STATUSES.includes(status);
}

/** Other tools can create jobs with operations the create page does not offer. */
export function formatOperation(operation: string): string {
  return OPERATION_LABELS[operation] ?? operation;
}

export function statusType(status: BatchJobStatus): StatusIndicatorProps.Type {
  return STATUS_TYPES[status] ?? 'in-progress';
}

const AWAITING_CONFIRMATION = 'Awaiting your confirmation to run';

export function formatStatus(job: Pick<BatchJobDetail, 'status' | 'isAwaitingConfirmation'>) {
  return job.isAwaitingConfirmation ? AWAITING_CONFIRMATION : job.status;
}

/**
 * The list has no cause for a suspension. S3 suspends only the jobs that wait for a
 * confirmation, and Playground asks for one with every job, so the list says so as the job page.
 */
export function formatListStatus(status: BatchJobStatus): string {
  return status === 'Suspended' ? AWAITING_CONFIRMATION : status;
}

type Progress = Pick<BatchJobSummary, 'totalTasks' | 'succeededTasks' | 'failedTasks'>;

/** Share of tasks that ran, whether they succeeded or failed. */
export function completedPercent({ totalTasks, succeededTasks, failedTasks }: Progress): number {
  if (totalTasks === 0) return 0;
  return Math.round(((succeededTasks + failedTasks) / totalTasks) * PERCENT);
}

/** "1 (33%)", as the console counts failed tasks. */
export function formatFailed({ totalTasks, failedTasks }: Progress): string {
  const percent = totalTasks === 0 ? 0 : Math.round((failedTasks / totalTasks) * PERCENT);
  return `${failedTasks} (${percent}%)`;
}

const OBJECT_ARN_PATTERN = /^arn:aws[\w-]*:s3:::([^/]+)\/(.+)$/;

/** The bucket and key of an object ARN such as arn:aws:s3:::bucket/key, or null for others. */
export function parseObjectArn(arn: string): { bucket: string; key: string } | null {
  const match = OBJECT_ARN_PATTERN.exec(arn);
  return match ? { bucket: match[1] ?? '', key: match[2] ?? '' } : null;
}
