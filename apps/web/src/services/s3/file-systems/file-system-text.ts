import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { isS3Uri } from '../../../components/s3-location';
import type { SubnetSummary } from '../../ec2/shared/ec2-shared-types';
import type { ImportRule, ImportTrigger, Synchronization } from './file-systems-types';

const SETTLING_STATUSES = ['creating', 'updating', 'deleting'];
const FAILED_STATUSES = ['error', 'misconfigured'];
const ABSOLUTE_PATH_PATTERN = /^\/([^/]+(\/[^/]+)*)?$/;
const UNIX_MODE_PATTERN = /^[0-7]{3,4}$/;
const NUMBER_LIST_PATTERN = /^\s*\d+\s*(,\s*\d+\s*)*$/;
/** Keeps "Available" and its icon on one line in a table. */
export const STATUS_COLUMN_WIDTH = 130;
export const MAX_POSIX_ID = 4_294_967_295;

export const IMPORT_TRIGGER_LABELS: Record<ImportTrigger, string> = {
  ON_DIRECTORY_FIRST_ACCESS: 'On first directory access',
  ON_FILE_ACCESS: 'On file access',
};

/** What S3 Files does until a file system has rules of its own. */
export const DEFAULT_SYNCHRONIZATION: Synchronization = {
  importRules: [{ prefix: '', trigger: 'ON_DIRECTORY_FIRST_ACCESS', sizeLessThan: 131_072 }],
  expirationDays: 30,
};

export function isSettling({ status }: { status: string }): boolean {
  return SETTLING_STATUSES.includes(status);
}

export function statusType(status: string): StatusIndicatorProps.Type {
  if (SETTLING_STATUSES.includes(status)) return 'in-progress';
  return FAILED_STATUSES.includes(status) ? 'error' : 'success';
}

/** "available" as "Available". */
export function formatStatus(status: string): string {
  return `${status.charAt(0).toUpperCase()}${status.slice(1)}`;
}

export interface FileSystemSource {
  bucketName: string;
  /** Ends with a slash, or is empty for the whole bucket. */
  prefix: string;
}

/** "s3://demo/data" as bucket "demo" and prefix "data/", or null when it is no S3 URI. */
export function parseSourceUri(uri: string): FileSystemSource | null {
  if (!isS3Uri(uri)) return null;
  const [bucketName = '', ...path] = uri.slice('s3://'.length).split('/');
  const prefix = path.join('/');
  return { bucketName, prefix: prefix && !prefix.endsWith('/') ? `${prefix}/` : prefix };
}

/** One subnet for each Availability Zone, which takes one mount target. */
export function oneSubnetPerZone(subnets: readonly SubnetSummary[]): SubnetSummary[] {
  const byZone = new Map<string, SubnetSummary>();
  for (const subnet of subnets) {
    const zone = subnet.availabilityZoneId ?? subnet.availabilityZone ?? subnet.subnetId;
    if (!byZone.has(zone)) byZone.set(zone, subnet);
  }
  return [...byZone.values()];
}

export function rootDirectoryError(path: string): string | undefined {
  return !path || ABSOLUTE_PATH_PATTERN.test(path)
    ? undefined
    : 'Enter an absolute path without a closing slash, such as /data.';
}

export function permissionsError(permissions: string): string | undefined {
  return UNIX_MODE_PATTERN.test(permissions) ? undefined : 'Enter a Unix mode, such as 755.';
}

export function groupListError(text: string): string | undefined {
  return !text.trim() || NUMBER_LIST_PATTERN.test(text)
    ? undefined
    : 'Enter group IDs separated by commas.';
}

export function parseGroupList(text: string): number[] {
  return text.trim() ? text.split(',').map(Number) : [];
}

/** The first problem of the rules as a whole, which no single row can show. */
export function importRulesError(rules: readonly Pick<ImportRule, 'prefix'>[]): string | undefined {
  const prefixes = rules.map(({ prefix }) => prefix);
  if (prefixes.filter((prefix) => prefix === '').length !== 1) {
    return 'Keep exactly one rule with an empty prefix. It covers the whole file system.';
  }
  return new Set(prefixes).size < prefixes.length ? 'Each rule needs its own prefix.' : undefined;
}

export function importPrefixError(prefix: string): string | undefined {
  return prefix === '' || prefix.endsWith('/') ? undefined : 'End the prefix with a slash.';
}
