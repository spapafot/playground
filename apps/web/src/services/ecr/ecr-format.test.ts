import { describe, expect, it } from 'vitest';

import {
  countPolicyStatements,
  formatEcrDateTime,
  formatEncryptionType,
  formatImageSize,
  formatImageTags,
  formatRepositoryTagCount,
  formatStatementCount,
  formatTagMutability,
  imageUri,
  shortDigest,
} from './ecr-format';

describe('formatEcrDateTime', () => {
  it('should write the month name, a two-digit day, the time and an hour offset', () => {
    // Act
    const formatted = formatEcrDateTime('2026-08-08T13:53:24.000Z');

    // Assert
    expect(formatted).toMatch(/^August 0[789], 2026, \d{2}:53:24 \(UTC[+-]\d{2}(:\d{2})?\)$/);
  });

  it('should show "-" for a missing or invalid date', () => {
    expect(formatEcrDateTime(null)).toBe('-');
    expect(formatEcrDateTime('not a date')).toBe('-');
  });
});

describe('formatImageSize', () => {
  it('should divide by 1,048,576 and keep two decimals like the console', () => {
    expect(formatImageSize(441_296_281)).toBe('420.85');
    expect(formatImageSize(2490)).toBe('0.00');
    expect(formatImageSize(null)).toBe('-');
  });
});

describe('formatTagMutability', () => {
  it.each([
    ['MUTABLE', [], 'Mutable'],
    ['IMMUTABLE', [], 'Immutable'],
    ['IMMUTABLE', ['latest'], 'Immutable + Exclusions'],
    ['MUTABLE', ['release-*'], 'Mutable + Exclusions'],
  ] as const)('should show %s with %j exclusions as %s', (tagMutability, exclusions, text) => {
    expect(formatTagMutability({ tagMutability, tagMutabilityExclusions: [...exclusions] })).toBe(
      text,
    );
  });
});

describe('formatEncryptionType', () => {
  it('should use the create form labels', () => {
    expect(formatEncryptionType('AES256')).toBe('AES-256');
    expect(formatEncryptionType('KMS')).toBe('AWS KMS');
  });
});

describe('image helpers', () => {
  const digest = `sha256:${'4f3c2b1a0d9e'.padEnd(64, '0')}`;

  it('should copy the URI with the first tag, or with the digest when untagged', () => {
    expect(imageUri('127.0.0.1:9297/app', { tags: ['v1', 'latest'], digest })).toBe(
      '127.0.0.1:9297/app:v1',
    );
    expect(imageUri('127.0.0.1:9297/app', { tags: [], digest })).toBe(
      `127.0.0.1:9297/app@${digest}`,
    );
  });

  it('should join tags with commas and show "-" for none', () => {
    expect(formatImageTags(['v1', 'latest'])).toBe('v1, latest');
    expect(formatImageTags([])).toBe('-');
  });

  it('should shorten a digest to 12 hex characters', () => {
    expect(shortDigest(digest)).toBe('sha256:4f3c2b1a0d9e');
  });
});

describe('policy and tag counts', () => {
  it('should count statements in a list, a single object or nothing', () => {
    expect(countPolicyStatements('{"Statement":[{"Effect":"Allow"},{"Effect":"Deny"}]}')).toBe(2);
    expect(countPolicyStatements('{"Statement":{"Effect":"Allow"}}')).toBe(1);
    expect(countPolicyStatements(null)).toBe(0);
    expect(countPolicyStatements('not json')).toBe(0);
  });

  it('should word the counts like the console', () => {
    expect(formatStatementCount(1)).toBe('1 statement');
    expect(formatStatementCount(3)).toBe('3 statements');
    expect(formatStatementCount(0)).toBe('No statements');
    expect(formatRepositoryTagCount(2)).toBe('2 repository tags');
    expect(formatRepositoryTagCount(1)).toBe('1 repository tag');
    expect(formatRepositoryTagCount(0)).toBe('No repository tags');
  });
});
