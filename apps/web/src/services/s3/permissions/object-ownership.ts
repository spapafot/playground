import type { ObjectOwnership } from '../s3-types';

/**
 * ACLs are disabled under this rule. S3 applies it to every bucket that has no explicit
 * ownership controls.
 */
export const ACLS_DISABLED_OWNERSHIP: ObjectOwnership = 'BucketOwnerEnforced';

export const ACLS_DISABLED_REASON =
  'ACLs are disabled by the Object Ownership setting of the bucket.';

export function areAclsEnabled(ownership: ObjectOwnership | null): boolean {
  return (ownership ?? ACLS_DISABLED_OWNERSHIP) !== ACLS_DISABLED_OWNERSHIP;
}
