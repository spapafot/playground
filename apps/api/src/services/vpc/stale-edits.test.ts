import { describe, expect, it } from 'vitest';
import { assertUnchanged } from './stale-edits.js';

describe('assertUnchanged', () => {
  it('should accept the same entries in another order', () => {
    expect(() => assertUnchanged('The routes of rtb-1', ['a', 'b'], ['b', 'a'])).not.toThrow();
  });

  it.each([
    ['an entry was added elsewhere', ['a', 'b'], ['a']],
    ['an entry was removed elsewhere', ['a'], ['a', 'b']],
    ['an entry was changed elsewhere', ['a', 'c'], ['a', 'b']],
  ])('should answer 409 when %s', (_case, current, previous) => {
    expect(() => assertUnchanged('The routes of rtb-1', current, previous)).toThrow(
      expect.objectContaining({
        name: 'CHANGED_SINCE_OPENED',
        message: expect.stringContaining(
          'The routes of rtb-1 changed since you opened this page.',
        ) as string,
        $metadata: { httpStatusCode: 409 },
      }),
    );
  });
});
