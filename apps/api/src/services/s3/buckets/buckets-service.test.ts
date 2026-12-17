import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListBucketsCommand,
  ListObjectVersionsCommand,
  PutBucketEncryptionCommand,
  PutBucketVersioningCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { emptyBucket, listBuckets } from './buckets-service.js';
import { createBucketsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const context = createTestS3Context();

describe('S3 buckets service', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  describe('listBuckets', () => {
    it('should return an empty array when there are no buckets', async () => {
      s3Mock.on(ListBucketsCommand).resolves({});

      const buckets = await listBuckets(context);

      expect(buckets).toEqual([]);
    });

    it('should fall back to the default region and build the ARN', async () => {
      s3Mock.on(ListBucketsCommand).resolves({
        Buckets: [{ Name: 'photos', CreationDate: new Date('2026-11-14T08:00:00Z') }],
      });

      const buckets = await listBuckets(context);

      expect(buckets).toEqual([
        {
          name: 'photos',
          region: 'us-east-1',
          creationDate: '2026-11-14T08:00:00.000Z',
          arn: 'arn:aws:s3:::photos',
        },
      ]);
    });
  });

  describe('POST /buckets', () => {
    const routes = withApiErrors(createBucketsRoutes(context));

    it('should create the bucket with its settings', async () => {
      s3Mock.on(ListBucketsCommand).resolves({ Buckets: [] });
      s3Mock.on(CreateBucketCommand).resolves({});
      s3Mock.on(PutPublicAccessBlockCommand).resolves({});
      s3Mock.on(PutBucketEncryptionCommand).resolves({});

      const { status } = await callRoute(routes, '/buckets', 'POST', {
        name: 'photos',
        ownership: 'ObjectWriter',
        publicAccessBlock: {
          blockPublicAcls: false,
          ignorePublicAcls: false,
          blockPublicPolicy: true,
          restrictPublicBuckets: true,
        },
        encryption: { type: 'aws:kms', kmsKeyId: 'alias/photos', bucketKeyEnabled: true },
      });

      expect(status).toBe(201);
      expect(s3Mock.commandCalls(CreateBucketCommand)[0]?.args[0].input).toMatchObject({
        Bucket: 'photos',
        ObjectOwnership: 'ObjectWriter',
      });
      expect(
        s3Mock.commandCalls(PutPublicAccessBlockCommand)[0]?.args[0].input
          .PublicAccessBlockConfiguration,
      ).toMatchObject({ BlockPublicAcls: false, BlockPublicPolicy: true });
      const encryption = s3Mock.commandCalls(PutBucketEncryptionCommand)[0]?.args[0].input;
      expect(encryption?.ServerSideEncryptionConfiguration?.Rules?.[0]).toEqual({
        ApplyServerSideEncryptionByDefault: {
          SSEAlgorithm: 'aws:kms',
          KMSMasterKeyID: 'alias/photos',
        },
        BucketKeyEnabled: true,
        BlockedEncryptionTypes: { EncryptionType: ['SSE-C'] },
      });
    });

    it('should not touch a bucket that exists already', async () => {
      s3Mock.on(ListBucketsCommand).resolves({ Buckets: [{ Name: 'photos' }] });

      const { status, body } = await callRoute(routes, '/buckets', 'POST', {
        name: 'photos',
        versioning: true,
      });

      expect(status).toBe(409);
      expect(body).toMatchObject({ error: { code: 'BucketAlreadyOwnedByYou' } });
      expect(s3Mock.commandCalls(CreateBucketCommand)).toHaveLength(0);
      expect(s3Mock.commandCalls(PutBucketVersioningCommand)).toHaveLength(0);
    });

    it('should remove the bucket again when a setting is refused', async () => {
      s3Mock.on(ListBucketsCommand).resolves({ Buckets: [] });
      s3Mock.on(CreateBucketCommand).resolves({});
      s3Mock.on(PutBucketVersioningCommand).rejects(awsError('InvalidRequest', 400, 'Refused.'));
      s3Mock.on(DeleteBucketCommand).rejects(awsError('InternalError', 500));

      const { status, body } = await callRoute(routes, '/buckets', 'POST', {
        name: 'photos',
        versioning: true,
      });

      expect(status).toBe(400);
      expect(body).toEqual({ error: { code: 'InvalidRequest', message: 'Refused.' } });
      expect(s3Mock.commandCalls(DeleteBucketCommand)).toHaveLength(1);
    });
  });

  describe('emptyBucket', () => {
    it('should delete every version and delete marker and count only the versions', async () => {
      s3Mock
        .on(ListObjectVersionsCommand)
        .resolvesOnce({
          Versions: [
            { Key: 'a', VersionId: 'v1' },
            { Key: 'a', VersionId: 'v2' },
          ],
          IsTruncated: true,
          NextKeyMarker: 'a',
          NextVersionIdMarker: 'v2',
        })
        .resolvesOnce({
          Versions: [{ Key: 'b', VersionId: 'v1' }],
          DeleteMarkers: [{ Key: 'c', VersionId: 'marker' }],
        });
      s3Mock.on(DeleteObjectsCommand).resolves({});

      const result = await emptyBucket(context, 'photos');

      expect(result).toEqual({ deletedCount: 3, failed: [] });
      const deletedVersions = s3Mock
        .commandCalls(DeleteObjectsCommand)
        .flatMap((call) => call.args[0].input.Delete?.Objects ?? [])
        .map((object) => `${object.Key}@${object.VersionId}`);
      expect(deletedVersions).toEqual(['a@v1', 'a@v2', 'b@v1', 'c@marker']);
    });

    it('should report the versions S3 kept', async () => {
      s3Mock.on(ListObjectVersionsCommand).resolves({
        Versions: [
          { Key: 'a', VersionId: 'v1' },
          { Key: 'locked', VersionId: 'v1' },
        ],
      });
      s3Mock.on(DeleteObjectsCommand).resolves({
        Errors: [{ Key: 'locked', VersionId: 'v1', Message: 'Protected by object lock.' }],
      });

      const result = await emptyBucket(context, 'photos');

      expect(result).toEqual({
        deletedCount: 1,
        failed: [{ key: 'locked', versionId: 'v1', message: 'Protected by object lock.' }],
      });
    });

    it('should delete nothing when the bucket is already empty', async () => {
      s3Mock.on(ListObjectVersionsCommand).resolves({});

      const result = await emptyBucket(context, 'photos');

      expect(result).toEqual({ deletedCount: 0, failed: [] });
      expect(s3Mock.commandCalls(DeleteObjectsCommand)).toHaveLength(0);
    });
  });
});
