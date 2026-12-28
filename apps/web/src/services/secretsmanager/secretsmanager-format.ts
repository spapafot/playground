import { EMPTY_VALUE } from '../../config';
import type { EncryptionKey, ReplicaStatus, SecretRotation } from './secretsmanager-types';

export const DEFAULT_KEY_ALIAS = 'aws/secretsmanager';
const ALIAS_PREFIX = 'alias/';
const DAY_FORMAT: Intl.DateTimeFormatOptions = {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
};
const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
};

const OWNING_SERVICE_NAMES: Readonly<Record<string, string>> = {
  rds: 'Amazon RDS',
  redshift: 'Amazon Redshift',
  'bedrock-agentcore': 'Amazon Bedrock AgentCore',
};

const REPLICA_STATUS_LABELS: Readonly<Record<ReplicaStatus, string>> = {
  InSync: 'In sync',
  InProgress: 'In progress',
  Failed: 'Failed',
};

function parseDate(isoTime: string | null | undefined): Date | null {
  if (!isoTime) return null;
  const date = new Date(isoTime);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "November 21, 2026", the day in UTC (Secrets Manager records "Last retrieved" by day). */
export function formatUtcDate(isoTime: string | null | undefined): string {
  const date = parseDate(isoTime);
  return date ? date.toLocaleDateString('en-US', DAY_FORMAT) : EMPTY_VALUE;
}

/** "November 21, 2026 at 08:47:08", in UTC, for the "(UTC)" columns. */
export function formatUtcDateTime(isoTime: string | null | undefined): string {
  const date = parseDate(isoTime);
  if (!date) return EMPTY_VALUE;
  return `${date.toLocaleDateString('en-US', DAY_FORMAT)} at ${date.toLocaleTimeString('en-US', TIME_FORMAT)}`;
}

/** "Tue, December 29, 2026 at 15:59:59 UTC", the console's next rotation date. */
export function formatNextRotation(isoTime: string | null): string {
  const date = parseDate(isoTime);
  if (!date) return EMPTY_VALUE;
  const weekday = date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' });
  return `${weekday}, ${formatUtcDateTime(isoTime)} UTC`;
}

/** "12/28/2026", the console's day on which a secret was scheduled for deletion, in UTC. */
export function formatDeletedOn(isoTime: string): string {
  return parseDate(isoTime)?.toLocaleDateString('en-US', { timeZone: 'UTC' }) ?? EMPTY_VALUE;
}

function formatUtcOffset(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const hours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offsetMinutes) % 60).padStart(2, '0');
  return `UTC${sign}${hours}:${minutes}`;
}

/** The console's "Last updated" text: "November 21, 2026 at 8:06 AM (UTC+02:00)", local time. */
export function formatLastUpdated(epochMs: number): string {
  if (!epochMs) return EMPTY_VALUE;
  const date = new Date(epochMs);
  const day = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} at ${time} (${formatUtcOffset(date)})`;
}

/** "Amazon RDS" for "rds"; other service ids as they are. */
export function formatOwningService(owningService: string): string {
  return OWNING_SERVICE_NAMES[owningService] ?? owningService;
}

export function formatReplicaStatus(status: ReplicaStatus | null): string {
  return status ? REPLICA_STATUS_LABELS[status] : EMPTY_VALUE;
}

/** The select label of a key: its alias, or its key ID when it has none. */
export function encryptionKeyOptionLabel(key: EncryptionKey): string {
  if (key.alias) return key.alias;
  const id = key.keyId ?? key.keyArn ?? '';
  return id.slice(id.lastIndexOf('/') + 1);
}

/**
 * How a secret's KmsKeyId reads: "aws/secretsmanager" for the default key (stored as nothing or
 * as its alias), the alias of a known customer key, else the key ID or alias as stored.
 */
export function formatEncryptionKey(
  kmsKeyId: string | null | undefined,
  keys: readonly EncryptionKey[] = [],
): string {
  if (!kmsKeyId) return DEFAULT_KEY_ALIAS;
  if (kmsKeyId.startsWith(ALIAS_PREFIX)) return kmsKeyId.slice(ALIAS_PREFIX.length);
  const known = keys.find((key) => key.keyId === kmsKeyId || key.keyArn === kmsKeyId);
  if (known) return encryptionKeyOptionLabel(known);
  return kmsKeyId.slice(kmsKeyId.lastIndexOf('/') + 1);
}

/** "rate(10 days)", "cron(...)" or "Every 30 days", or "-" without a schedule. */
export function formatRotationSchedule(rotation: SecretRotation): string {
  if (rotation.scheduleExpression) return rotation.scheduleExpression;
  if (rotation.automaticallyAfterDays !== null) {
    const days = rotation.automaticallyAfterDays;
    return `Every ${days} day${days === 1 ? '' : 's'}`;
  }
  return EMPTY_VALUE;
}

/** "3 hours" for "3h". */
export function formatWindowDuration(duration: string | null): string {
  if (!duration) return EMPTY_VALUE;
  const hours = Number.parseInt(duration, 10);
  return Number.isNaN(hours) ? duration : `${hours} hour${hours === 1 ? '' : 's'}`;
}

/** The ARN of a replica: the one of the primary secret with the Region of the replica. */
export function replicaArn(primaryArn: string, region: string): string {
  return primaryArn.replace(/^(arn:[^:]+:secretsmanager:)[^:]+/, `$1${region}`);
}

/** The name inside a secret's ARN, without the six characters Secrets Manager adds to it. */
export function secretNameFromArn(secretArn: string): string {
  return (secretArn.split(':secret:')[1] ?? secretArn).replace(/-[A-Za-z0-9]{6}$/, '');
}

/** The function name of a Lambda ARN ("arn:aws:lambda:...:function:<name>[:qualifier]"). */
export function lambdaFunctionName(functionArn: string | null): string {
  if (!functionArn) return EMPTY_VALUE;
  const parts = functionArn.split(':');
  const functionIndex = parts.indexOf('function');
  return functionIndex >= 0 ? (parts[functionIndex + 1] ?? functionArn) : functionArn;
}
