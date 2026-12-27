import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { isPostgresEngine } from '../rds-format';
import type { DatabaseKind } from '../rds-paths';
import type { ExportTask, KmsKey, Snapshot } from './backups-types';

const PERCENT_COMPLETE = 100;
const MAX_EXPORT_ID_LENGTH = 60;
const ARN_ACCOUNT_INDEX = 4;
// RDS identifiers: a letter first, then letters, digits and hyphens, no "--", no trailing "-"
const RDS_ID_PATTERN = /^[A-Za-z](?!.*--)[A-Za-z0-9-]*(?<!-)$/;
const S3_URI_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])(?:\/(.*))?$/;
const ALIAS_PREFIX = 'alias/';
const AWS_MANAGED_RDS_ALIAS = 'alias/aws/rds';

export const EXPORT_ID_CONSTRAINT =
  "1 to 60 alphanumeric characters or hyphens. First character must be a letter. Can't contain two consecutive hyphens. Can't end with a hyphen.";

/** One key per row across the two snapshot kinds, whose names may repeat. */
export function snapshotKey(snapshot: Pick<Snapshot, 'kind' | 'id'>): string {
  return `${snapshot.kind}:${snapshot.id}`;
}

/** "Completed" once a snapshot is available, otherwise its progress ("40%"). */
export function formatProgress(snapshot: Pick<Snapshot, 'status' | 'percentProgress'>): string {
  if (snapshot.status === 'available' || snapshot.percentProgress === PERCENT_COMPLETE) {
    return 'Completed';
  }
  return snapshot.percentProgress === null ? EMPTY_VALUE : `${snapshot.percentProgress}%`;
}

/** Whether RDS took the snapshot itself; it also deletes such a snapshot itself. */
export function isSystemSnapshot(snapshot: Pick<Snapshot, 'snapshotType'>): boolean {
  return snapshot.snapshotType === 'automated';
}

/** "manual" → "Manual", as the console's Snapshot type column. */
export function formatSnapshotType(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return type.charAt(0).toUpperCase() + type.slice(1);
}

/** The account in an ARN (arn:aws:rds:<region>:<account>:...), the Owner column. */
export function ownerFromArn(arn: string): string {
  return arn.split(':')[ARN_ACCOUNT_INDEX] || EMPTY_VALUE;
}

export function formatYesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export function formatEncryption(encrypted: boolean): string {
  return encrypted ? 'Enabled' : 'Not enabled';
}

export function formatValue(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === '' ? EMPTY_VALUE : String(value);
}

/** The noun the console uses for each kind in labels ("DB instance", "DB cluster"). */
export function databaseNoun(kind: DatabaseKind): string {
  return kind === 'instance' ? 'DB instance' : 'DB cluster';
}

/** The error under a snapshot or export identifier field, or null when RDS accepts it. */
export function validateExportId(id: string): string | null {
  const trimmed = id.trim();
  if (!trimmed) return 'Enter an export identifier.';
  if (trimmed.length > MAX_EXPORT_ID_LENGTH || !RDS_ID_PATTERN.test(trimmed)) {
    return 'The export identifier does not meet the constraints.';
  }
  return null;
}

const EXPORT_STATUS_LABELS: Record<string, string> = {
  STARTING: 'Starting',
  IN_PROGRESS: 'In progress',
  COMPLETE: 'Complete',
  CANCELING: 'Canceling',
  CANCELED: 'Canceled',
  FAILED: 'Failed',
};

export function formatExportStatus(status: string): string {
  return EXPORT_STATUS_LABELS[status] ?? status;
}

export function exportStatusType(status: string): StatusIndicatorProps.Type {
  if (status === 'COMPLETE') return 'success';
  if (status === 'FAILED') return 'error';
  if (status === 'CANCELED') return 'stopped';
  return 'in-progress';
}

/** Whether CancelExportTask can still stop the task. */
export function isExportRunning(status: string): boolean {
  return status === 'STARTING' || status === 'IN_PROGRESS';
}

/** SNAPSHOT covers DB and DB cluster snapshots; CLUSTER is a cluster exported directly. */
export function formatSourceType(sourceType: string | null): string {
  if (sourceType === 'SNAPSHOT') return 'Snapshot';
  if (sourceType === 'CLUSTER') return 'Cluster';
  return formatValue(sourceType);
}

export interface ExportSource {
  /** A snapshot's page, or a database's for a cluster exported directly. */
  resource: 'snapshot' | 'database';
  kind: DatabaseKind;
  id: string;
}

/** Reads "arn:aws:rds:<region>:<account>:snapshot:<id>" (or cluster-snapshot, cluster). */
export function parseExportSource(sourceArn: string): ExportSource | null {
  const parts = sourceArn.split(':');
  const [resourceType, ...idParts] = parts.slice(ARN_ACCOUNT_INDEX + 1);
  const id = idParts.join(':');
  if (!id) return null;
  if (resourceType === 'snapshot') return { resource: 'snapshot', kind: 'instance', id };
  if (resourceType === 'cluster-snapshot') return { resource: 'snapshot', kind: 'cluster', id };
  if (resourceType === 'cluster') return { resource: 'database', kind: 'cluster', id };
  return null;
}

/** The folder an export writes to: "<prefix>/<id>/" in its bucket. */
export function exportFolder(task: Pick<ExportTask, 'id' | 's3Prefix'>): string {
  const prefix = task.s3Prefix?.replace(/\/+$/, '');
  return prefix ? `${prefix}/${task.id}/` : `${task.id}/`;
}

/** "s3://bucket/some/prefix/" → bucket and "some/prefix"; null for anything else. */
export function parseS3Uri(uri: string): { bucket: string; prefix: string | null } | null {
  const match = S3_URI_PATTERN.exec(uri.trim());
  if (!match) return null;
  const prefix = (match[2] ?? '').replace(/^\/+|\/+$/g, '');
  return { bucket: match[1] ?? '', prefix: prefix || null };
}

/** What the Partial export takes. A MySQL or MariaDB database has no schemas between its tables. */
export function exportIdentifierHints(engine: string): {
  scope: string;
  format: string;
  example: string;
} {
  if (!isPostgresEngine(engine)) {
    return {
      scope: 'Export specific databases or tables.',
      format: 'Enter one or more databases or tables, separated by spaces, as database[.table].',
      example: 'mydatabase mydatabase2.mytable1',
    };
  }
  return {
    scope: 'Export specific databases, schemas or tables.',
    format:
      'Enter one or more databases, schemas or tables, separated by spaces, as database[.schema][.table].',
    example: 'mydatabase mydatabase2.myschema1 mydatabase2.myschema2.mytable1',
  };
}

/** The names of the Partial export's "Identifiers", separated by spaces. */
export function parseExportIdentifiers(text: string): string[] {
  return text.split(/\s+/).filter((identifier) => identifier !== '');
}

export function isAwsManagedKey(key: KmsKey): boolean {
  return key.keyManager === 'AWS';
}

/** The console names a key by its alias ("aws/rds", "(default) aws/rds") or its ID. */
export function kmsKeyLabel(key: KmsKey): string {
  const alias = key.aliases[0];
  if (!alias) return key.id;
  const name = alias.startsWith(ALIAS_PREFIX) ? alias.slice(ALIAS_PREFIX.length) : alias;
  return alias === AWS_MANAGED_RDS_ALIAS ? `(default) ${name}` : name;
}

/**
 * AWS makes its managed key for RDS when something uses it first, and takes the alias for it. Until
 * then the account's list doesn't have the key.
 */
const UNUSED_RDS_KEY: KmsKey = {
  id: '',
  arn: AWS_MANAGED_RDS_ALIAS,
  aliases: [AWS_MANAGED_RDS_ALIAS],
  description: 'Created when it is first used',
  keyManager: 'AWS',
  createdAt: null,
};

/** The keys that can encrypt a snapshot or a cluster: aws/rds is always one of them. */
export function withDefaultRdsKey(keys: readonly KmsKey[]): KmsKey[] {
  return findDefaultRdsKey(keys) ? [...keys] : [UNUSED_RDS_KEY, ...keys];
}

/** The AWS managed key for RDS, which the console offers as the copy's default. */
export function findDefaultRdsKey(keys: readonly KmsKey[]): KmsKey | undefined {
  return keys.find((key) => key.aliases.includes(AWS_MANAGED_RDS_ALIAS));
}

/** Whether `keyId` (an ID, ARN or alias, as RDS reports it) names this key. */
export function isSameKey(key: KmsKey, keyId: string | null): boolean {
  if (!keyId) return false;
  return key.id === keyId || key.arn === keyId || key.aliases.includes(keyId);
}
