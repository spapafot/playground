import { describe, expect, it } from 'vitest';
import { summarizeAccess, type AccessSettings } from './access-summary.js';

const BLOCK_ALL = {
  blockPublicAcls: true,
  ignorePublicAcls: true,
  blockPublicPolicy: true,
  restrictPublicBuckets: true,
};
const BLOCK_NONE = {
  blockPublicAcls: false,
  ignorePublicAcls: false,
  blockPublicPolicy: false,
  restrictPublicBuckets: false,
};

const PRIVATE_BUCKET: AccessSettings = {
  publicAccessBlock: BLOCK_ALL,
  isPolicyPublic: false,
  ownership: 'BucketOwnerEnforced',
  acl: { ownerId: 'owner', grants: [] },
};

describe('summarizeAccess', () => {
  it('should report a bucket with the default settings as not public', () => {
    expect(summarizeAccess(PRIVATE_BUCKET)).toBe('not-public');
  });

  it('should report a public policy unless public buckets are restricted', () => {
    const settings = { ...PRIVATE_BUCKET, isPolicyPublic: true };

    expect(summarizeAccess({ ...settings, publicAccessBlock: BLOCK_NONE })).toBe('public');
    expect(summarizeAccess(settings)).toBe('not-public');
  });

  it('should report a public ACL only while ACLs are in effect', () => {
    const settings: AccessSettings = {
      ...PRIVATE_BUCKET,
      publicAccessBlock: BLOCK_NONE,
      ownership: 'ObjectWriter',
      acl: {
        ownerId: 'owner',
        grants: [{ grantee: 'everyone', canonicalId: null, permissions: ['READ'] }],
      },
    };

    expect(summarizeAccess(settings)).toBe('public');
    expect(summarizeAccess({ ...settings, ownership: 'BucketOwnerEnforced' })).toBe('not-public');
  });

  it('should warn that objects can be public when ACLs are enabled and not blocked', () => {
    const settings = { ...PRIVATE_BUCKET, ownership: 'BucketOwnerPreferred' };

    expect(summarizeAccess({ ...settings, publicAccessBlock: BLOCK_NONE })).toBe(
      'objects-can-be-public',
    );
    expect(summarizeAccess({ ...settings, publicAccessBlock: null })).toBe('objects-can-be-public');
  });
});
