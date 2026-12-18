import { describe, expect, it } from 'vitest';
import { toAccessLevels } from './access-levels.js';

describe('toAccessLevels', () => {
  it('should name the level of single actions in the order of the console', () => {
    expect(toAccessLevels(['s3:PutObject', 's3:ListBucket', 's3:PutObjectTagging'])).toEqual([
      'List',
      'Write',
      'Tagging',
    ]);
  });

  it('should match wildcards', () => {
    expect(toAccessLevels(['s3:Get*'])).toEqual(['Read']);
    expect(toAccessLevels(['s3:PutBucketPolic?'])).toEqual(['Permissions']);
    expect(toAccessLevels(['s3:*'])).toEqual(['List', 'Read', 'Write', 'Permissions', 'Tagging']);
  });

  it('should ignore case, as IAM does', () => {
    expect(toAccessLevels(['S3:getobject'])).toEqual(['Read']);
  });

  it('should have no level for an action S3 does not know', () => {
    expect(toAccessLevels(['s3:Unknown', 'sqs:SendMessage'])).toEqual([]);
  });
});
