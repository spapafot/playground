import { describe, expect, it } from 'vitest';

import { PLAIN_TAG_TEXT_ERROR, validatePlainTags } from './plain-tags';

describe('validatePlainTags', () => {
  it('should accept letters of any language, numbers, spaces and the AWS symbols', () => {
    // Act
    const errors = validatePlainTags([{ key: 'Κλειδί 1', value: 'a+b-c=d._:/@ é' }]);

    // Assert
    expect(errors).toEqual([null]);
  });

  it.each([
    ['a key', { key: 'a#', value: '' }],
    ['a value', { key: 'a', value: '<b>' }],
  ])('should refuse other characters in %s', (_label, tag) => {
    // Act
    const errors = validatePlainTags([tag]);

    // Assert
    expect(errors).toEqual([PLAIN_TAG_TEXT_ERROR]);
  });

  it('should keep the checks of every tag', () => {
    // Act
    const errors = validatePlainTags([{ key: '', value: 'b' }]);

    // Assert
    expect(errors).toEqual(['Enter a tag key.']);
  });
});
