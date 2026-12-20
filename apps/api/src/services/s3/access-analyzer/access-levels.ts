/** The access levels the console shows, in its order. */
export const ACCESS_LEVELS = ['List', 'Read', 'Write', 'Permissions', 'Tagging'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/**
 * The bucket and object actions of the S3 service authorization reference by access level.
 * ListFindings returns actions only, and they may hold wildcards, so the levels need the full list.
 */
export const ACTIONS_BY_LEVEL: Record<AccessLevel, readonly string[]> = {
  List: [
    'ListBucket',
    'ListBucketMultipartUploads',
    'ListBucketVersions',
    'ListMultipartUploadParts',
  ],
  Read: [
    'GetAccelerateConfiguration',
    'GetAnalyticsConfiguration',
    'GetBucketAcl',
    'GetBucketCORS',
    'GetBucketLocation',
    'GetBucketLogging',
    'GetBucketNotification',
    'GetBucketObjectLockConfiguration',
    'GetBucketOwnershipControls',
    'GetBucketPolicy',
    'GetBucketPolicyStatus',
    'GetBucketPublicAccessBlock',
    'GetBucketRequestPayment',
    'GetBucketTagging',
    'GetBucketVersioning',
    'GetBucketWebsite',
    'GetEncryptionConfiguration',
    'GetIntelligentTieringConfiguration',
    'GetInventoryConfiguration',
    'GetLifecycleConfiguration',
    'GetMetricsConfiguration',
    'GetObject',
    'GetObjectAcl',
    'GetObjectAttributes',
    'GetObjectLegalHold',
    'GetObjectRetention',
    'GetObjectTagging',
    'GetObjectTorrent',
    'GetObjectVersion',
    'GetObjectVersionAcl',
    'GetObjectVersionAttributes',
    'GetObjectVersionForReplication',
    'GetObjectVersionTagging',
    'GetObjectVersionTorrent',
    'GetReplicationConfiguration',
  ],
  Write: [
    'AbortMultipartUpload',
    'DeleteBucket',
    'DeleteBucketWebsite',
    'DeleteObject',
    'DeleteObjectVersion',
    'PutAccelerateConfiguration',
    'PutAnalyticsConfiguration',
    'PutBucketCORS',
    'PutBucketLogging',
    'PutBucketNotification',
    'PutBucketObjectLockConfiguration',
    'PutBucketOwnershipControls',
    'PutBucketRequestPayment',
    'PutBucketVersioning',
    'PutBucketWebsite',
    'PutEncryptionConfiguration',
    'PutIntelligentTieringConfiguration',
    'PutInventoryConfiguration',
    'PutLifecycleConfiguration',
    'PutMetricsConfiguration',
    'PutObject',
    'PutObjectLegalHold',
    'PutObjectRetention',
    'PutReplicationConfiguration',
    'ReplicateDelete',
    'ReplicateObject',
    'RestoreObject',
  ],
  Permissions: [
    'BypassGovernanceRetention',
    'DeleteBucketPolicy',
    'ObjectOwnerOverrideToBucketOwner',
    'PutBucketAcl',
    'PutBucketPolicy',
    'PutBucketPublicAccessBlock',
    'PutObjectAcl',
    'PutObjectVersionAcl',
  ],
  Tagging: [
    'DeleteObjectTagging',
    'DeleteObjectVersionTagging',
    'PutBucketTagging',
    'PutObjectTagging',
    'PutObjectVersionTagging',
    'ReplicateTags',
  ],
};

/** IAM action patterns ignore case; "*" stands for any text and "?" for one character. */
function toActionPattern(action: string): RegExp {
  const pattern = action
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replaceAll('*', '.*')
    .replaceAll('?', '.');
  return new RegExp(`^${pattern}$`, 'i');
}

export function toAccessLevels(actions: readonly string[]): AccessLevel[] {
  const patterns = actions.map(toActionPattern);
  return ACCESS_LEVELS.filter((level) =>
    ACTIONS_BY_LEVEL[level].some((name) => patterns.some((pattern) => pattern.test(`s3:${name}`))),
  );
}
