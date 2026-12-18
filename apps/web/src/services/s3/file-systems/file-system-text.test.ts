import { describe, expect, it } from 'vitest';

import {
  groupListError,
  importRulesError,
  parseSourceUri,
  permissionsError,
  rootDirectoryError,
  statusType,
} from './file-system-text';

describe('parseSourceUri', () => {
  it.each([
    ['s3://demo', { bucketName: 'demo', prefix: '' }],
    ['s3://demo/', { bucketName: 'demo', prefix: '' }],
    ['s3://demo/a/b', { bucketName: 'demo', prefix: 'a/b/' }],
    ['s3://demo/a/', { bucketName: 'demo', prefix: 'a/' }],
    ['demo', null],
  ])('should read %s', (uri, expected) => {
    expect(parseSourceUri(uri)).toEqual(expected);
  });
});

describe('importRulesError', () => {
  it('should ask for exactly one rule that covers the whole file system', () => {
    expect(importRulesError([{ prefix: '' }, { prefix: 'a/' }])).toBeUndefined();
    expect(importRulesError([{ prefix: 'a/' }])).toMatch('exactly one rule');
    expect(importRulesError([{ prefix: '' }, { prefix: '' }])).toMatch('exactly one rule');
  });

  it('should refuse the same prefix twice', () => {
    expect(importRulesError([{ prefix: '' }, { prefix: 'a/' }, { prefix: 'a/' }])).toBe(
      'Each rule needs its own prefix.',
    );
  });
});

describe('access point fields', () => {
  it('should take absolute paths without a closing slash', () => {
    expect(rootDirectoryError('')).toBeUndefined();
    expect(rootDirectoryError('/')).toBeUndefined();
    expect(rootDirectoryError('/a/b')).toBeUndefined();
    expect(rootDirectoryError('a')).toBeDefined();
    expect(rootDirectoryError('/a/')).toBeDefined();
  });

  it('should take octal modes and lists of group IDs', () => {
    expect(permissionsError('0755')).toBeUndefined();
    expect(permissionsError('888')).toBeDefined();
    expect(groupListError('1, 2')).toBeUndefined();
    expect(groupListError('1,,2')).toBeDefined();
  });
});

describe('statusType', () => {
  it('should tell states that settle from states that failed', () => {
    expect(statusType('creating')).toBe('in-progress');
    expect(statusType('available')).toBe('success');
    expect(statusType('misconfigured')).toBe('error');
  });
});
