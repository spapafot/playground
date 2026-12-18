import { describe, expect, it } from 'vitest';

import { validateLambdaTags } from './lambda-tags';

describe('validateLambdaTags', () => {
  it('should refuse keys with the reserved aws: prefix in any case', () => {
    // Act
    const errors = validateLambdaTags([
      { key: 'aws:team', value: '' },
      { key: ' AWS:stage', value: '' },
      { key: 'team-aws:', value: '' },
    ]);

    // Assert
    expect(errors).toEqual([
      'Tag keys can\'t start with "aws:".',
      'Tag keys can\'t start with "aws:".',
      null,
    ]);
  });

  it('should keep the shared rules for empty and repeated keys', () => {
    // Act
    const errors = validateLambdaTags([
      { key: '', value: '' },
      { key: 'team', value: '' },
      { key: 'team', value: '' },
    ]);

    // Assert
    expect(errors).toEqual(['Enter a tag key.', null, 'Tag keys must be unique.']);
  });
});
