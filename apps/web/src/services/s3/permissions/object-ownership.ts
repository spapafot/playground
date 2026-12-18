import type { ObjectOwnership } from '../s3-types';

/**
 * ACLs are disabled under this rule. S3 applies it to every bucket that has no explicit
 * ownership controls.
 */
export const ACLS_DISABLED_OWNERSHIP: ObjectOwnership = 'BucketOwnerEnforced';

export function areAclsEnabled(ownership: ObjectOwnership | null): boolean {
  return (ownership ?? ACLS_DISABLED_OWNERSHIP) !== ACLS_DISABLED_OWNERSHIP;
}
