import type { AccessControlList, BucketPermissions } from '../s3-types';
import { BLOCK_EVERYTHING } from './public-access-settings';

export const PERMISSIONS_ROUTE = 'GET /api/s3/buckets/demo/permissions';

export const OWNER_ONLY_ACL: AccessControlList = {
  ownerId: 'owner-id',
  grants: [
    {
      grantee: 'owner',
      canonicalId: 'owner-id',
      permissions: ['READ', 'WRITE', 'READ_ACP', 'WRITE_ACP'],
    },
  ],
};

/** What a new bucket reports, changed per test. */
export function createPermissions(overrides: Partial<BucketPermissions> = {}): BucketPermissions {
  return {
    access: 'not-public',
    publicAccessBlock: { status: 'ok', value: BLOCK_EVERYTHING },
    policy: { status: 'ok', value: null },
    ownership: { status: 'ok', value: 'BucketOwnerEnforced' },
    acl: { status: 'ok', value: OWNER_ONLY_ACL },
    cors: { status: 'ok', value: null },
    ...overrides,
  };
}
