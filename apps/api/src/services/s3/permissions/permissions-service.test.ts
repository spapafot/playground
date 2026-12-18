import {
  GetBucketAclCommand,
  GetBucketCorsCommand,
  GetBucketOwnershipControlsCommand,
  GetBucketPolicyCommand,
  GetBucketPolicyStatusCommand,
  GetPublicAccessBlockCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, createTestS3Context } from '../s3-test-context.js';
import { getBucketPermissions } from './permissions-service.js';

const s3Mock = mockClient(S3Client);
const context = createTestS3Context();

describe('S3 permissions service', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  describe('getBucketPermissions', () => {
    it('should report an unexpected failure as an error section', async () => {
      s3Mock.on(GetPublicAccessBlockCommand).rejects(awsError('AccessDenied', 403));
      s3Mock.on(GetBucketPolicyCommand).resolves({ Policy: '{"Version":"2012-10-17"}' });
      s3Mock.on(GetBucketPolicyStatusCommand).resolves({ PolicyStatus: { IsPublic: false } });
      s3Mock.on(GetBucketAclCommand).resolves({ Owner: { ID: 'owner-id' }, Grants: [] });
      s3Mock.on(GetBucketOwnershipControlsCommand).resolves({
        OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] },
      });
      s3Mock.on(GetBucketCorsCommand).rejects(awsError('NoSuchCORSConfiguration', 404));

      const permissions = await getBucketPermissions(context, 'photos');

      expect(permissions).toEqual({
        access: null,
        publicAccessBlock: { status: 'error', message: 'AccessDenied' },
        policy: { status: 'ok', value: '{"Version":"2012-10-17"}' },
        ownership: { status: 'ok', value: 'BucketOwnerEnforced' },
        acl: { status: 'ok', value: { ownerId: 'owner-id', grants: [] } },
        cors: { status: 'ok', value: null },
      });
    });
  });
});
