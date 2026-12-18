import { describe, expect, it } from 'vitest';
import {
  BUCKET_ACL_PERMISSIONS,
  OBJECT_ACL_PERMISSIONS,
  toAccessControlList,
  toAccessControlPolicy,
} from './s3-acl.js';

const OWNER = { ID: 'owner-id' };
const EVERYONE_URI = 'http://acs.amazonaws.com/groups/global/AllUsers';

describe('S3 ACL mapping', () => {
  describe('toAccessControlList', () => {
    it('should expand FULL_CONTROL and join the grants of one grantee', () => {
      const acl = toAccessControlList(
        OWNER,
        [
          { Grantee: { Type: 'CanonicalUser', ID: 'owner-id' }, Permission: 'FULL_CONTROL' },
          { Grantee: { Type: 'Group', URI: EVERYONE_URI }, Permission: 'READ_ACP' },
          { Grantee: { Type: 'Group', URI: EVERYONE_URI }, Permission: 'READ' },
          { Grantee: { Type: 'CanonicalUser', ID: 'other-id' }, Permission: 'WRITE' },
        ],
        BUCKET_ACL_PERMISSIONS,
      );

      expect(acl).toEqual({
        ownerId: 'owner-id',
        grants: [
          {
            grantee: 'owner',
            canonicalId: 'owner-id',
            permissions: ['READ', 'WRITE', 'READ_ACP', 'WRITE_ACP'],
          },
          { grantee: 'everyone', canonicalId: null, permissions: ['READ', 'READ_ACP'] },
          { grantee: 'account', canonicalId: 'other-id', permissions: ['WRITE'] },
        ],
      });
    });
  });

  describe('toAccessControlPolicy', () => {
    it('should send one grant per permission and FULL_CONTROL when all are given', () => {
      const policy = toAccessControlPolicy(
        OWNER,
        [
          {
            grantee: 'owner',
            canonicalId: null,
            permissions: ['READ', 'READ_ACP', 'WRITE_ACP'],
          },
          { grantee: 'everyone', canonicalId: null, permissions: ['READ'] },
          { grantee: 'account', canonicalId: 'other-id', permissions: [] },
        ],
        OBJECT_ACL_PERMISSIONS,
      );

      expect(policy).toEqual({
        Owner: OWNER,
        Grants: [
          { Grantee: { Type: 'CanonicalUser', ID: 'owner-id' }, Permission: 'FULL_CONTROL' },
          { Grantee: { Type: 'Group', URI: EVERYONE_URI }, Permission: 'READ' },
        ],
      });
    });
  });
});
