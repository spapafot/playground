import { describe, expect, it } from 'vitest';

import { toListEdit } from './list-edit';

describe('toListEdit', () => {
  it('should hold what was added and what was removed', () => {
    expect(toListEdit(['a', 'b'], ['b', 'c'])).toEqual({ add: ['c'], remove: ['a'] });
  });

  it('should be empty for the same entries in another order', () => {
    expect(toListEdit(['a', 'b'], ['b', 'a'])).toEqual({ add: [], remove: [] });
  });
});
