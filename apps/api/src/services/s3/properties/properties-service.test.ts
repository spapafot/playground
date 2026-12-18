import {
  GetBucketEncryptionCommand,
  GetBucketNotificationConfigurationCommand,
  GetBucketTaggingCommand,
  GetBucketVersioningCommand,
  GetBucketWebsiteCommand,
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
    s3Mock.onAnyCommand().resolves({});
  });

  describe('getBucketProperties', () => {
    it('should treat never-configured settings as empty values', async () => {
      s3Mock.on(GetBucketTaggingCommand).rejects(awsError('NoSuchTagSet', 404));
      s3Mock
        .on(GetBucketEncryptionCommand)
        .rejects(awsError('ServerSideEncryptionConfigurationNotFoundError', 404));
      s3Mock
        .on(GetObjectLockConfigurationCommand)
        .rejects(awsError('ObjectLockConfigurationNotFoundError', 404));
      s3Mock.on(GetBucketWebsiteCommand).rejects(awsError('NoSuchWebsiteConfiguration', 404));

      const properties = await getBucketProperties(context, 'photos');

      expect(properties).toEqual({
        versioning: { status: 'ok', value: { status: 'Disabled', mfaDelete: 'Disabled' } },
        abac: { status: 'ok', value: { enabled: false } },
        tags: { status: 'ok', value: {} },
        encryption: { status: 'ok', value: null },
        archiveConfigurations: { status: 'ok', value: [] },
        accessLogging: { status: 'ok', value: null },
        notifications: {
          status: 'ok',
          value: { eventBridgeEnabled: false, eventNotifications: [] },
        },
        transferAcceleration: { status: 'ok', value: { enabled: false } },
        objectLock: { status: 'ok', value: { enabled: false, defaultRetention: null } },
        requesterPays: { status: 'ok', value: { enabled: false } },
        website: { status: 'ok', value: null },
      });
    });

    it('should read the encryption key, the website endpoint and the retention', async () => {
      s3Mock.on(GetBucketEncryptionCommand).resolves({
        ServerSideEncryptionConfiguration: {
          Rules: [
            {
              ApplyServerSideEncryptionByDefault: {
                SSEAlgorithm: 'aws:kms',
                KMSMasterKeyID: 'alias/photos',
              },
              BucketKeyEnabled: true,
              BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
            },
          ],
        },
      });
      s3Mock.on(GetBucketWebsiteCommand).resolves({ IndexDocument: { Suffix: 'index.html' } });
      s3Mock.on(GetObjectLockConfigurationCommand).resolves({
        ObjectLockConfiguration: {
          ObjectLockEnabled: 'Enabled',
          Rule: { DefaultRetention: { Mode: 'GOVERNANCE', Years: 2 } },
        },
      });

      const properties = await getBucketProperties(context, 'photos');

      expect(properties.encryption).toMatchObject({
        value: {
          type: 'aws:kms',
          kmsKeyId: 'alias/photos',
          bucketKeyEnabled: true,
          isSseCBlocked: true,
        },
      });
      expect(properties.website).toMatchObject({
        value: {
          hostingType: 'host',
          indexDocument: 'index.html',
          endpoint: 'https://127.0.0.1:9297/_aws/s3-website/photos/',
        },
      });
      expect(properties.objectLock).toMatchObject({
        value: {
          enabled: true,
          defaultRetention: { mode: 'GOVERNANCE', period: 2, unit: 'years' },
        },
      });
    });

    it('should name the notifications of every destination type in one list', async () => {
      s3Mock.on(GetBucketNotificationConfigurationCommand).resolves({
        EventBridgeConfiguration: {},
        QueueConfigurations: [
          {
            Id: 'to-queue',
            QueueArn: 'queue-arn',
            Events: ['s3:ObjectCreated:*'],
            Filter: {
              Key: {
                FilterRules: [
                  { Name: 'Prefix' as 'prefix', Value: 'in/' },
                  { Name: 'Suffix' as 'suffix', Value: '.txt' },
                ],
              },
            },
          },
        ],
        LambdaFunctionConfigurations: [
          { Id: 'to-function', LambdaFunctionArn: 'function-arn', Events: ['s3:ObjectRemoved:*'] },
        ],
      });

      const properties = await getBucketProperties(context, 'photos');

      expect(properties.notifications).toEqual({
        status: 'ok',
        value: {
          eventBridgeEnabled: true,
          eventNotifications: [
            {
              name: 'to-function',
              events: ['s3:ObjectRemoved:*'],
              prefix: '',
              suffix: '',
              destinationType: 'lambda',
              destinationArn: 'function-arn',
            },
            {
              name: 'to-queue',
              events: ['s3:ObjectCreated:*'],
              prefix: 'in/',
              suffix: '.txt',
              destinationType: 'sqs',
              destinationArn: 'queue-arn',
            },
          ],
        },
      });
    });

    it('should mark only the unimplemented section as unsupported', async () => {
      s3Mock.on(GetBucketVersioningCommand).resolves({ Status: 'Enabled' });
      s3Mock.on(GetBucketTaggingCommand).rejects(awsError('NotImplemented', 501));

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
