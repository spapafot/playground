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
