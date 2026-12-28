import { describe, expect, it } from 'vitest';

import { sliderValue } from './slider-value';

describe('sliderValue', () => {
  it.each([
    ['0.4', 0.4],
    ['7', 1],
    ['-2', 0],
    ['', 0],
    ['abc', 0],
  ])('should show "%s" as %s', (text, expected) => {
    expect(sliderValue(text, 0, 1)).toBe(expected);
  });
});
