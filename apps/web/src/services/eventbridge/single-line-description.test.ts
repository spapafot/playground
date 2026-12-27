import { describe, expect, it } from 'vitest';

import { singleLineDescriptionError } from './single-line-description';

describe('singleLineDescriptionError', () => {
  it.each(['', 'Order events', 'ends with a line break, which is not sent\n'])(
    'should accept %j',
    (description) => {
      expect(singleLineDescriptionError(description)).toBeUndefined();
    },
  );

  it('should refuse a line break inside the text', () => {
    expect(singleLineDescriptionError('first\nsecond')).toBe(
      "The description can't have line breaks.",
    );
  });

  it('should refuse more than 512 characters', () => {
    expect(singleLineDescriptionError('x'.repeat(513))).toBe(
      'The description can have up to 512 characters.',
    );
  });
});
