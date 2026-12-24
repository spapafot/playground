import { describe, expect, it } from 'vitest';

import { matchCountText } from './match-count';

describe('matchCountText', () => {
  it.each([
    [undefined, '0 matches'],
    [0, '0 matches'],
    [1, '1 match'],
    [2, '2 matches'],
  ])('should word %s as "%s"', (count, text) => {
    expect(matchCountText(count)).toBe(text);
  });
});
