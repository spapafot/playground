import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetBucketEncryptionCommand,
  GetBucketPolicyCommand,
  ListDirectoryBucketsCommand,
  ListObjectsV2Command,
  PutBucketEncryptionCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { ListTagsForResourceCommand, S3ControlClient } from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createDirectoryBucketsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const controlMock = mockClient(S3ControlClient);
const NAME = 'demo--use1-az4--x-s3';
const SDK_BUCKET = {
  Name: NAME,
  BucketArn: `arn:aws:s3express:us-east-1:000000000000:bucket/${NAME}`,
  CreationDate: new Date('2026-12-01T10:00:00Z'),
};

function routes() {
  return withApiErrors(createDirectoryBucketsRoutes(createTestAreaContext()));
}

describe('S3 directory bucket routes', () => {
  beforeEach(() => {
    s3Mock.reset();
    controlMock.reset();
    s3Mock.on(ListDirectoryBucketsCommand).resolves({ Buckets: [SDK_BUCKET] });
    s3Mock.on(GetBucketPolicyCommand).rejects(awsError('NoSuchBucketPolicy', 404));
    s3Mock.on(GetBucketEncryptionCommand).resolves({
      ServerSideEncryptionConfiguration: {
        Rules: [{ ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } }],
      },
    });
    controlMock.on(ListTagsForResourceCommand).resolves({ Tags: [] });
  });

  it('should describe a bucket with the zone of its name', async () => {
    const response = await callRoute(routes(), `/directory-buckets/${NAME}`);

    expect(response).toMatchObject({
      status: 200,
      body: {
        bucket: {
          name: NAME,
          availabilityZoneId: 'use1-az4',
          region: 'us-east-1',
          encryption: { type: 'AES256', kmsKeyId: null },
          policy: null,
          tags: {},
        },
      },
    });
  });

  it('should answer 404 for a bucket that is not a directory bucket of the account', async () => {
    const response = await callRoute(routes(), '/directory-buckets/other--use1-az4--x-s3');

    expect(response.status).toBe(404);
  });

  it('should create a bucket in one zone and set a KMS key afterwards', async () => {
    s3Mock
      .on(ListDirectoryBucketsCommand)
      .resolvesOnce({ Buckets: [] })
      .resolves({ Buckets: [SDK_BUCKET] });
    s3Mock.on(CreateBucketCommand).resolves({});
    s3Mock.on(PutBucketEncryptionCommand).resolves({});

    const response = await callRoute(routes(), '/directory-buckets', 'POST', {
      baseName: 'demo',
      availabilityZoneId: 'use1-az4',
      encryption: { type: 'aws:kms', kmsKeyId: 'key-1' },
    });

    expect(response.status).toBe(201);
    expect(s3Mock.commandCalls(CreateBucketCommand)[0]?.args[0].input).toMatchObject({
      Bucket: NAME,
      CreateBucketConfiguration: {
        Location: { Type: 'AvailabilityZone', Name: 'use1-az4' },
        Bucket: { Type: 'Directory', DataRedundancy: 'SingleAvailabilityZone' },
      },
    });
    expect(s3Mock.commandCalls(PutBucketEncryptionCommand)[0]?.args[0].input).toMatchObject({
      ServerSideEncryptionConfiguration: {
        Rules: [
          {
            ApplyServerSideEncryptionByDefault: {
              SSEAlgorithm: 'aws:kms',
              KMSMasterKeyID: 'key-1',
            },
            BucketKeyEnabled: true,
          },
        ],
      },
    });
  });

  it('should refuse a name that exists, which the emulator would accept', async () => {
    const response = await callRoute(routes(), '/directory-buckets', 'POST', {
      baseName: 'demo',
      availabilityZoneId: 'use1-az4',
    });

    expect(response.status).toBe(409);
    expect(s3Mock.commandCalls(CreateBucketCommand)).toHaveLength(0);
  });

  it('should empty a bucket page by page', async () => {
    s3Mock
      .on(ListObjectsV2Command)
      .resolvesOnce({ Contents: [{ Key: 'a' }, { Key: 'b' }] })
      .resolvesOnce({ Contents: [{ Key: 'c' }] })
      .resolves({});
    s3Mock.on(DeleteObjectsCommand).resolves({});

    const response = await callRoute(routes(), `/directory-buckets/${NAME}/empty`, 'POST');

    expect(response).toEqual({ status: 200, body: { deletedCount: 3 } });
  });

  it('should stop emptying when an object cannot be deleted', async () => {
    s3Mock.on(ListObjectsV2Command).resolves({ Contents: [{ Key: 'a' }] });
    s3Mock
      .on(DeleteObjectsCommand)
      .resolves({ Errors: [{ Key: 'a', Code: 'AccessDenied', Message: 'Access Denied' }] });

    const response = await callRoute(routes(), `/directory-buckets/${NAME}/empty`, 'POST');

    expect(response.status).toBe(500);
    expect(s3Mock.commandCalls(DeleteObjectsCommand)).toHaveLength(1);
  });
});
