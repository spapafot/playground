import type { SubscriptionDetail } from '../sns-types';

const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 365;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

export const DEFAULT_ARCHIVE_RETENTION_DAYS = '30';
export const ARCHIVE_RETENTION_CONSTRAINT = `From ${MIN_RETENTION_DAYS} to ${MAX_RETENTION_DAYS} days.`;

export function validateArchiveRetention(days: string): string | undefined {
  const trimmed = days.trim();
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) {
    return `Enter a whole number of days. ${ARCHIVE_RETENTION_CONSTRAINT}`;
  }
  const isInRange = Number(trimmed) >= MIN_RETENTION_DAYS && Number(trimmed) <= MAX_RETENTION_DAYS;
  return isInRange ? undefined : `Keep messages ${ARCHIVE_RETENTION_CONSTRAINT.toLowerCase()}`;
}

/** The ArchivePolicy attribute; "{}" turns the archive off. */
export function archivePolicyText(isEnabled: boolean, days: string): string {
  return JSON.stringify(isEnabled ? { MessageRetentionPeriod: Number(days.trim()) } : {});
}

export interface ReplayRange {
  startingPoint: string;
  /** Null replays up to the newest message and then delivers new ones. */
  endingPoint: string | null;
}

export function replayPolicyText({ startingPoint, endingPoint }: ReplayRange): string {
  return JSON.stringify({
    PointType: 'Timestamp',
    StartingPoint: startingPoint,
    ...(endingPoint ? { EndingPoint: endingPoint } : {}),
  });
}

export function replayRangeOf(subscription: SubscriptionDetail): ReplayRange | null {
  if (!subscription.replayPolicy) return null;
  try {
    const policy = JSON.parse(subscription.replayPolicy) as {
      StartingPoint?: string;
      EndingPoint?: string;
    };
    return policy.StartingPoint
      ? { startingPoint: policy.StartingPoint, endingPoint: policy.EndingPoint ?? null }
      : null;
  } catch {
    return null;
  }
}
