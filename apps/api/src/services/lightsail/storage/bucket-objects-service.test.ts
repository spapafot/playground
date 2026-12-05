import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  createBucketFolder,
  deleteBucketObjects,
  listBucketObjects,
  toBucketObjectListing,
} from './bucket-objects-service.js';

const s3Mock = mockClient(S3Client);
const context = createTestLightsailContext();
const BUCKET = 'lc-ls-st-bucket';

describe('Lightsail bucket objects service', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  describe('toBucketObjectListing', () => {
    it('should name the folders and objects relative to the prefix and hide the folder marker', () => {
      // Act
      const listing = toBucketObjectListing(
        [
          {
            $metadata: {},
            CommonPrefixes: [{ Prefix: 'docs/2026/' }],
            Contents: [
              { Key: 'docs/', Size: 0 },
              {
                Key: 'docs/hello.txt',
                Size: 11,
                LastModified: new Date('2026-11-21T14:02:01.000Z'),
              },
            ],
          },
        ],
        'docs/',
      );

      // Assert
      expect(listing).toEqual({
        prefix: 'docs/',
        folders: [{ prefix: 'docs/2026/', name: '2026' }],
        objects: [
          {
            key: 'docs/hello.txt',
            name: 'hello.txt',
            size: 11,
            lastModified: '2026-11-21T14:02:01.000Z',
          },
        ],
        isTruncated: false,
      });
    });
  });

  describe('listBucketObjects', () => {
    it('should read the pages of a folder with the "/" delimiter', async () => {
      // Arrange
      s3Mock
        .on(ListObjectsV2Command, { ContinuationToken: undefined })
        .resolves({ Contents: [{ Key: 'a.txt' }], IsTruncated: true, NextContinuationToken: 't' })
        .on(ListObjectsV2Command, { ContinuationToken: 't' })
        .resolves({ Contents: [{ Key: 'b.txt' }], IsTruncated: false });

      // Act
      const listing = await listBucketObjects(context, BUCKET, '');

      // Assert
      expect(listing.objects.map((object) => object.key)).toEqual(['a.txt', 'b.txt']);
      expect(listing.isTruncated).toBe(false);
      expect(s3Mock.commandCalls(ListObjectsV2Command)[0]?.args[0].input).toEqual({
        Bucket: BUCKET,
        Prefix: undefined,
        Delimiter: '/',
        ContinuationToken: undefined,
      });
    });

    it('should stop after ten pages and say the listing is truncated', async () => {
      // Arrange
      s3Mock
        .on(ListObjectsV2Command)
        .resolves({ Contents: [{ Key: 'a.txt' }], IsTruncated: true, NextContinuationToken: 't' });

      // Act
      const listing = await listBucketObjects(context, BUCKET, '');

      // Assert
      expect(s3Mock.commandCalls(ListObjectsV2Command)).toHaveLength(10);
      expect(listing.isTruncated).toBe(true);
    });
  });

  describe('createBucketFolder', () => {
    it('should store a zero-byte object named like the folder', async () => {
      // Arrange
      s3Mock.on(PutObjectCommand).resolves({});

      // Act
      await createBucketFolder(context, BUCKET, 'docs/new/');

      // Assert
      const input = s3Mock.commandCalls(PutObjectCommand)[0]?.args[0].input;
      expect(input).toMatchObject({ Bucket: BUCKET, Key: 'docs/new/' });
      expect(input?.Body).toEqual(new Uint8Array());
    });
  });

  describe('deleteBucketObjects', () => {
    it('should delete the keys and everything under each folder prefix', async () => {
      // Arrange
      s3Mock.on(DeleteObjectsCommand).resolves({});
      s3Mock
        .on(ListObjectsV2Command, { Prefix: 'docs/' })
        .resolves({ Contents: [{ Key: 'docs/' }, { Key: 'docs/hello.txt' }] });

      // Act
      const deletedCount = await deleteBucketObjects(context, BUCKET, ['root.txt'], ['docs/']);

      // Assert
      expect(deletedCount).toBe(3);
      const deleted = s3Mock
        .commandCalls(DeleteObjectsCommand)
        .flatMap((call) => call.args[0].input.Delete?.Objects?.map((object) => object.Key));
      expect(deleted).toEqual(['root.txt', 'docs/', 'docs/hello.txt']);
    });
  });
});
