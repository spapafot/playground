import { describe, expect, it } from 'vitest';

import { validateTags } from './tags';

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
});
