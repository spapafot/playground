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
  it('should write one quoted row per finding', () => {
    const csv = toFindingsCsv([FINDING, { ...FINDING, isPublic: false, principals: ['a"b'] }]);

    expect(csv.split('\r\n')).toEqual([
      '"Bucket name","Finding type","Shared through","Status","Access level","External principal"',
      '"open-data","Public access","Bucket policy","Active","List, Read","Everyone (*)"',
      '"open-data","Cross-account access","Bucket policy","Active","List, Read","a""b"',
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
