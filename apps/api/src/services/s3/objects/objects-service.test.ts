import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestS3Context } from '../s3-test-context.js';
import { deleteObjects, listObjects } from './objects-service.js';

const s3Mock = mockClient(S3Client);
const context = createTestS3Context();

describe('S3 objects service', () => {
  beforeEach(() => {
    s3Mock.reset();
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

      const listing = await listObjects(context, 'photos', 'docs/');

      expect(listing.folders).toEqual([{ prefix: 'docs/archive/' }]);
      expect(listing.objects.map((object) => object.key)).toEqual(['docs/hello.txt']);
      expect(listing.nextContinuationToken).toBeNull();
    });
  });

  describe('deleteObjects', () => {
    it('should delete the given keys and everything under each prefix', async () => {
      s3Mock
        .on(ListObjectsV2Command, { Prefix: 'docs/' })
        .resolves({ Contents: [{ Key: 'docs/a.txt' }, { Key: 'docs/deep/b.txt' }] });
      s3Mock.on(DeleteObjectsCommand).resolves({});

      const deletedCount = await deleteObjects(context, 'photos', ['top.txt'], ['docs/']);

      expect(deletedCount).toBe(3);
      const deletedKeys = s3Mock
        .commandCalls(DeleteObjectsCommand)
        .flatMap((call) => call.args[0].input.Delete?.Objects?.map((object) => object.Key));
      expect(deletedKeys).toEqual(['top.txt', 'docs/a.txt', 'docs/deep/b.txt']);
    });
  });
});
