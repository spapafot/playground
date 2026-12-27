import { describe, expect, it } from 'vitest';

import { validateBedrockTags } from './bedrock-tags';

describe('validateBedrockTags', () => {
  it('should name the part of a tag with a character that Bedrock refuses', () => {
    // Act
    const messages = validateBedrockTags([
      { key: 'team', value: 'A b_c.d:e/f=g+h-i@j' },
      { key: 'markup', value: '<b>v</b>' },
      { key: 'cost#1', value: '' },
      { key: '', value: '' },
    ]);

    // Assert
    expect(messages).toEqual([
      null,
      expect.stringMatching(/^A tag value can have only/),
      expect.stringMatching(/^A tag key can have only/),
      'Enter a tag key.',
    ]);
  });

  it('should accept a stored tag that the user left alone', () => {
    // Arrange
    const stored = [{ key: 'cost#1', value: 'a' }];

    // Assert
    expect(validateBedrockTags(stored, stored)).toEqual([null]);
    expect(validateBedrockTags([{ key: 'cost#1', value: 'b' }], stored)).not.toEqual([null]);
  });
});
