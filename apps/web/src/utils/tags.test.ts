import { describe, expect, it } from 'vitest';

import { hasTagChanges, validateKeyValueRows, validateTagKeys, validateTags } from './tags';

describe('validateTags', () => {
  it('should refuse keys that start with aws: in any case', () => {
    // Arrange
    const tags = [
      { key: 'aws:team', value: 'a' },
      { key: 'AWS:Owner', value: 'b' },
      { key: ' aws:padded', value: 'c' },
    ];

    // Act
    const errors = validateTags(tags);

    // Assert
    expect(errors).toEqual([
      'Tag keys can\'t start with "aws:".',
      'Tag keys can\'t start with "aws:".',
      'Tag keys can\'t start with "aws:".',
    ]);
  });

  it('should accept keys that only contain aws', () => {
    // Arrange
    const tags = [
      { key: 'team:aws', value: '' },
      { key: 'aws-owner', value: '' },
    ];

    // Act
    const errors = validateTags(tags);

    // Assert
    expect(errors).toEqual([null, null]);
  });

  it('should refuse keys over 128 characters and values over 256 characters', () => {
    // Arrange
    const tags = [
      { key: 'k'.repeat(128), value: 'v'.repeat(256) },
      { key: 'k'.repeat(129), value: '' },
      { key: 'long-value', value: 'v'.repeat(257) },
      { key: '\u{1F600}'.repeat(128), value: '' },
    ];

    // Act
    const errors = validateTags(tags);

    // Assert
    expect(errors).toEqual([
      null,
      'Tag keys can have up to 128 characters.',
      'Tag values can have up to 256 characters.',
      null,
    ]);
  });

  it('should report an empty key before a repeated one', () => {
    // Arrange
    const tags = [
      { key: 'team', value: 'a' },
      { key: ' team ', value: 'b' },
      { key: ' ', value: 'c' },
    ];

    // Act
    const errors = validateTags(tags);

    // Assert
    expect(errors).toEqual([null, 'Tag keys must be unique.', 'Enter a tag key.']);
  });

  it('should report a repeated key before a long value', () => {
    // Arrange
    const tags = [
      { key: 'team', value: 'a' },
      { key: 'team', value: 'x'.repeat(257) },
    ];

    // Act
    const errors = validateTags(tags);

    // Assert
    expect(errors).toEqual([null, 'Tag keys must be unique.']);
  });
});

describe('validateTagKeys', () => {
  it('should check the keys and leave long values to the form', () => {
    // Arrange
    const tags = [
      { key: 'team', value: 'x'.repeat(257) },
      { key: 'aws:owner', value: 'a' },
      { key: 'team', value: 'b' },
    ];

    // Act
    const errors = validateTagKeys(tags);

    // Assert
    expect(errors).toEqual([
      null,
      'Tag keys can\'t start with "aws:".',
      'Tag keys must be unique.',
    ]);
  });
});

describe('validateKeyValueRows', () => {
  it('should refuse only empty and repeated keys, without the rules of AWS tags', () => {
    // Arrange
    const rows = [
      { key: 'aws:label', value: 'x'.repeat(300) },
      { key: 'k'.repeat(200), value: 'a' },
      { key: 'aws:label', value: 'b' },
      { key: ' ', value: 'c' },
    ];

    // Act
    const errors = validateKeyValueRows(rows);

    // Assert
    expect(errors).toEqual([null, null, 'Tag keys must be unique.', 'Enter a tag key.']);
  });
});

describe('hasTagChanges', () => {
  it('should ignore the order of the tags and those of AWS, which no form edits', () => {
    // Arrange
    const loaded = { team: 'a', env: 'dev', 'aws:cloudformation:stack-name': 'shop' };

    // Act
    const isChanged = hasTagChanges(loaded, { env: 'dev', team: 'a' });

    // Assert
    expect(isChanged).toBe(false);
  });

  it('should see an added, a changed and a removed tag', () => {
    expect(hasTagChanges({ team: 'a' }, { team: 'a', env: 'dev' })).toBe(true);
    expect(hasTagChanges({ team: 'a' }, { team: 'b' })).toBe(true);
    expect(hasTagChanges({ team: 'a' }, {})).toBe(true);
  });
});
