import { describe, expect, it } from 'vitest';

import { countExternalAccess, formatAccessLevels, toFindingsCsv } from './access-analyzer-text';
import type { BucketFinding } from './access-analyzer-types';

const FINDING: BucketFinding = {
  id: 'f1',
  bucketName: 'open-data',
  isPublic: true,
  status: 'ACTIVE',
  accessLevels: ['List', 'Read'],
  actions: ['s3:GetObject', 's3:ListBucket'],
  principals: ['*'],
  condition: {},
  sources: ['POLICY'],
  updatedAt: null,
  isPublicAccessBlocked: false,
};

describe('toFindingsCsv', () => {
  it('should write the columns of the page in one quoted row per finding', () => {
    const shared = {
      ...FINDING,
      isPublic: false,
      principals: ['a"b'],
      isPublicAccessBlocked: true,
    };

    const csv = toFindingsCsv([FINDING, shared]);

    expect(csv.split('\r\n')).toEqual([
      '"Bucket name","Shared through","Status","Access level","External principal","Last updated","Block all public access"',
      '"open-data","Bucket policy","Active","List, Read","Everyone (*)","-","Off"',
      '"open-data","Bucket policy","Active","List, Read","a""b","-","On"',
    ]);
  });
});

describe('countExternalAccess', () => {
  it('should leave out buckets that block public access', () => {
    const blocked = { ...FINDING, bucketName: 'blocked', isPublicAccessBlocked: true };

    expect(countExternalAccess([FINDING, { ...FINDING, id: 'f2' }, blocked])).toEqual({
      publicBuckets: 1,
      sharedBuckets: 0,
    });
  });
});

describe('formatAccessLevels', () => {
  it('should show the actions when none has a level', () => {
    expect(formatAccessLevels({ ...FINDING, accessLevels: [], actions: ['s3:New'] })).toBe(
      's3:New',
    );
  });
});
