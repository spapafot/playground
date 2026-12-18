import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import type { BucketFinding } from './access-analyzer-types';

const ANALYZER_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,254}$/;
/** The principal of a statement that allows everyone. */
const EVERYONE = '*';
const ACTIVE_STATUS = 'ACTIVE';

const STATUS_LABELS: Record<string, string> = { ACTIVE: 'Active', ARCHIVED: 'Archived' };
const SOURCE_LABELS: Record<string, string> = {
  POLICY: 'Bucket policy',
  BUCKET_ACL: 'Bucket access control list (ACL)',
  S3_ACCESS_POINT: 'Access point policy',
};

export interface ExternalAccessCounts {
  publicBuckets: number;
  sharedBuckets: number;
}

export function analyzerNameError(name: string): string | undefined {
  return ANALYZER_NAME_PATTERN.test(name)
    ? undefined
    : 'Enter up to 255 letters, digits, hyphens, periods and underscores. Start with a letter.';
}

export function formatFindingStatus(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function formatSharedThrough({ sources }: BucketFinding): string {
  return sources.map((source) => SOURCE_LABELS[source] ?? source).join(', ') || EMPTY_VALUE;
}

export function formatAccessLevels({ accessLevels, actions }: BucketFinding): string {
  // Actions outside the S3 action list have no level
  return (accessLevels.length > 0 ? accessLevels : actions).join(', ') || EMPTY_VALUE;
}

export function formatPrincipals({ principals }: BucketFinding): string {
  return (
    principals.map((name) => (name === EVERYONE ? 'Everyone (*)' : name)).join(', ') || EMPTY_VALUE
  );
}

function countBuckets(findings: readonly BucketFinding[]): number {
  return new Set(findings.map(({ bucketName }) => bucketName)).size;
}

/**
 * Whether a finding still counts. AWS resolves the finding of a bucket that blocks public access;
 * the emulator keeps it active, so it is left out here.
 */
function isOpenFinding({ status, isPublic, isPublicAccessBlocked }: BucketFinding): boolean {
  return status === ACTIVE_STATUS && !(isPublic && isPublicAccessBlocked);
}

/** Buckets with open findings, as the console's summary counts them. */
export function countExternalAccess(findings: readonly BucketFinding[]): ExternalAccessCounts {
  const open = findings.filter(isOpenFinding);
  return {
    publicBuckets: countBuckets(open.filter(({ isPublic }) => isPublic)),
    sharedBuckets: countBuckets(open.filter(({ isPublic }) => !isPublic)),
  };
}

/** The open findings of one bucket, for its Permissions overview. */
export function selectBucketFindings(
  findings: readonly BucketFinding[],
  bucketName: string,
): BucketFinding[] {
  return findings.filter((finding) => finding.bucketName === bucketName && isOpenFinding(finding));
}

export function formatFindingType({ isPublic }: BucketFinding): string {
  return isPublic ? 'Public access' : 'Cross-account access';
}

function toCsvRow(cells: readonly string[]): string {
  return cells.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',');
}

export function formatPublicAccessBlocked({ isPublicAccessBlocked }: BucketFinding): string {
  return isPublicAccessBlocked ? 'On' : 'Off';
}

/** The "Download report" file: the columns of the page, one row per finding. */
export function toFindingsCsv(findings: readonly BucketFinding[]): string {
  const header = [
    'Bucket name',
    'Shared through',
    'Status',
    'Access level',
    'External principal',
    'Last updated',
    'Block all public access',
  ];
  const rows = findings.map((finding) => [
    finding.bucketName,
    formatSharedThrough(finding),
    formatFindingStatus(finding.status),
    formatAccessLevels(finding),
    formatPrincipals(finding),
    formatDateTime(finding.updatedAt),
    formatPublicAccessBlocked(finding),
  ]);
  return [header, ...rows].map(toCsvRow).join('\r\n');
}
