import {
  DeleteObjectsCommand,
  ListBucketsCommand,
  ListObjectVersionsCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createS3Service } from './s3-service.js';

const s3Mock = mockClient(S3Client);
const service = createS3Service(() => new S3Client({ region: 'us-east-1' }), 'us-east-1');

describe('S3 service', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  describe('listBuckets', () => {
    it('should return an empty array when there are no buckets', async () => {
      s3Mock.on(ListBucketsCommand).resolves({});

      const buckets = await service.listBuckets();

      expect(buckets).toEqual([]);
    });

    it('should fall back to the default region and build the ARN', async () => {
      s3Mock.on(ListBucketsCommand).resolves({
        Buckets: [{ Name: 'photos', CreationDate: new Date('2026-11-14T08:00:00Z') }],
      });

      const buckets = await service.listBuckets();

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

  describe('listObjects', () => {
    it('should separate folders from objects and hide the folder placeholder', async () => {
      s3Mock.on(ListObjectsV2Command).resolves({
        CommonPrefixes: [{ Prefix: 'docs/archive/' }],
        Contents: [
          { Key: 'docs/', Size: 0 },
          { Key: 'docs/hello.txt', Size: 17, ETag: '"abc"', StorageClass: 'STANDARD' },
        ],
      });

      const listing = await service.listObjects('photos', 'docs/');

      expect(listing.folders).toEqual([{ prefix: 'docs/archive/' }]);
      expect(listing.objects.map((object) => object.key)).toEqual(['docs/hello.txt']);
      expect(listing.nextContinuationToken).toBeNull();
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

      const deletedCount = await service.emptyBucket('photos');

      expect(deletedCount).toBe(3);
      const deletedVersions = s3Mock
        .commandCalls(DeleteObjectsCommand)
        .flatMap((call) => call.args[0].input.Delete?.Objects ?? [])
        .map((object) => `${object.Key}@${object.VersionId}`);
      expect(deletedVersions).toEqual(['a@v1', 'a@v2', 'b@v1', 'c@marker']);
    });

    it('should delete nothing when the bucket is already empty', async () => {
      s3Mock.on(ListObjectVersionsCommand).resolves({});

      const deletedCount = await service.emptyBucket('photos');

      expect(deletedCount).toBe(0);
      expect(s3Mock.commandCalls(DeleteObjectsCommand)).toHaveLength(0);
    });
  });
});
