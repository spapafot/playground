import {
  DeleteObjectsCommand,
  ListBucketsCommand,
  ListObjectVersionsCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestS3Context } from '../s3-test-context.js';
import { emptyBucket, listBuckets } from './buckets-service.js';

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
