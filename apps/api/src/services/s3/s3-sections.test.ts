import {
  DeleteObjectsCommand,
  GetBucketCorsCommand,
  GetBucketEncryptionCommand,
  GetBucketOwnershipControlsCommand,
  GetBucketPolicyCommand,
  GetBucketTaggingCommand,
  GetBucketVersioningCommand,
  GetObjectLockConfigurationCommand,
  GetPublicAccessBlockCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createS3Service } from './s3-service.js';

const s3Mock = mockClient(S3Client);
const service = createS3Service(() => new S3Client({ region: 'us-east-1' }), 'us-east-1');

function awsError(name: string, httpStatusCode: number) {
  return Object.assign(new Error(name), { name, $metadata: { httpStatusCode } });
}

describe('S3 bucket sections', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  describe('getBucketProperties', () => {
    it('should treat never-configured settings as empty values', async () => {
      s3Mock.on(GetBucketVersioningCommand).resolves({});
      s3Mock.on(GetBucketTaggingCommand).rejects(awsError('NoSuchTagSet', 404));
      s3Mock
        .on(GetBucketEncryptionCommand)
        .rejects(awsError('ServerSideEncryptionConfigurationNotFoundError', 404));
      s3Mock
        .on(GetObjectLockConfigurationCommand)
        .rejects(awsError('ObjectLockConfigurationNotFoundError', 404));

      const properties = await service.getBucketProperties('photos');

      expect(properties).toEqual({
        versioning: { status: 'ok', value: { status: 'Disabled', mfaDelete: 'Disabled' } },
        tags: { status: 'ok', value: {} },
        encryption: { status: 'ok', value: null },
        objectLock: { status: 'ok', value: { enabled: false } },
      });
    });

    it('should mark only the unimplemented section as unsupported', async () => {
      s3Mock.on(GetBucketVersioningCommand).resolves({ Status: 'Enabled' });
      s3Mock.on(GetBucketTaggingCommand).rejects(awsError('NotImplemented', 501));
      s3Mock.on(GetBucketEncryptionCommand).resolves({});
      s3Mock.on(GetObjectLockConfigurationCommand).resolves({});

      const properties = await service.getBucketProperties('photos');

      expect(properties.tags).toEqual({ status: 'unsupported' });
      expect(properties.versioning).toMatchObject({ status: 'ok', value: { status: 'Enabled' } });
    });

    it('should fail the whole request when the bucket does not exist', async () => {
      s3Mock.onAnyCommand().rejects(awsError('NoSuchBucket', 404));

      await expect(service.getBucketProperties('missing')).rejects.toMatchObject({
        name: 'NoSuchBucket',
      });
    });
  });

  describe('getBucketPermissions', () => {
    it('should report an unexpected failure as an error section', async () => {
      s3Mock.on(GetPublicAccessBlockCommand).rejects(awsError('AccessDenied', 403));
      s3Mock.on(GetBucketPolicyCommand).resolves({ Policy: '{"Version":"2012-10-17"}' });
      s3Mock.on(GetBucketOwnershipControlsCommand).resolves({
        OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] },
      });
      s3Mock.on(GetBucketCorsCommand).rejects(awsError('NoSuchCORSConfiguration', 404));

      const permissions = await service.getBucketPermissions('photos');

      expect(permissions).toEqual({
        publicAccessBlock: { status: 'error', message: 'AccessDenied' },
        policy: { status: 'ok', value: '{"Version":"2012-10-17"}' },
        ownership: { status: 'ok', value: 'BucketOwnerEnforced' },
        cors: { status: 'ok', value: null },
      });
    });
  });

  describe('deleteObjects', () => {
    it('should delete the given keys and everything under each prefix', async () => {
      s3Mock
        .on(ListObjectsV2Command, { Prefix: 'docs/' })
        .resolves({ Contents: [{ Key: 'docs/a.txt' }, { Key: 'docs/deep/b.txt' }] });
      s3Mock.on(DeleteObjectsCommand).resolves({});

      const deletedCount = await service.deleteObjects('photos', ['top.txt'], ['docs/']);

      expect(deletedCount).toBe(3);
      const deletedKeys = s3Mock
        .commandCalls(DeleteObjectsCommand)
        .flatMap((call) => call.args[0].input.Delete?.Objects?.map((object) => object.Key));
      expect(deletedKeys).toEqual(['top.txt', 'docs/a.txt', 'docs/deep/b.txt']);
    });
  });
});
