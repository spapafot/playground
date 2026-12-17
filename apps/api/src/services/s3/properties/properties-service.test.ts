import {
  GetBucketEncryptionCommand,
  GetBucketTaggingCommand,
  GetBucketVersioningCommand,
  GetObjectLockConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, createTestS3Context } from '../s3-test-context.js';
import { getBucketProperties } from './properties-service.js';

const s3Mock = mockClient(S3Client);
const context = createTestS3Context();

describe('S3 properties service', () => {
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

      const properties = await getBucketProperties(context, 'photos');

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

      const properties = await getBucketProperties(context, 'photos');

      expect(properties.tags).toEqual({ status: 'unsupported' });
      expect(properties.versioning).toMatchObject({ status: 'ok', value: { status: 'Enabled' } });
    });

    it('should fail the whole request when the bucket does not exist', async () => {
      s3Mock.onAnyCommand().rejects(awsError('NoSuchBucket', 404));

      await expect(getBucketProperties(context, 'missing')).rejects.toMatchObject({
        name: 'NoSuchBucket',
      });
    });
  });
});
