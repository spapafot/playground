import { grantsPublicAccess, type AccessControlList } from '../s3-acl.js';
import type { PublicAccessBlock } from './permissions-service.js';

/** The console's one-line answer to "who can reach this bucket?". */
export type BucketAccess = 'public' | 'objects-can-be-public' | 'not-public';

const ACLS_DISABLED_OWNERSHIP = 'BucketOwnerEnforced';

export interface AccessSettings {
  publicAccessBlock: PublicAccessBlock | null;
  /** Whether S3 evaluates the bucket policy as public. */
  isPolicyPublic: boolean;
  ownership: string | null;
  acl: AccessControlList | null;
}

export function summarizeAccess(settings: AccessSettings): BucketAccess {
  const { publicAccessBlock, isPolicyPublic, ownership, acl } = settings;
  if (isPolicyPublic && !publicAccessBlock?.restrictPublicBuckets) return 'public';

  const areAclsInEffect =
    ownership !== ACLS_DISABLED_OWNERSHIP && !publicAccessBlock?.ignorePublicAcls;
  if (!areAclsInEffect) return 'not-public';
  if (acl && grantsPublicAccess(acl)) return 'public';
  return publicAccessBlock?.blockPublicAcls ? 'not-public' : 'objects-can-be-public';
}
