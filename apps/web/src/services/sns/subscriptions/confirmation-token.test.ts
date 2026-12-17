import { describe, expect, it } from 'vitest';

import { readConfirmationToken } from './confirmation-token';

describe('readConfirmationToken', () => {
  it.each([
    ['https://127.0.0.1:9297/?Action=ConfirmSubscription&Token=abc', 'abc'],
    [' abc ', 'abc'],
    ['https://example.com/', null],
    ['   ', null],
  ])('should read "%s" as %s', (text, expected) => {
    expect(readConfirmationToken(text)).toBe(expected);
  });
});
