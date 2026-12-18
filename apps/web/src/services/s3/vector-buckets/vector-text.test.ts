import { describe, expect, it } from 'vitest';

import { formatMetadata, parseJsonObject, parseVector } from './vector-text';

describe('parseVector', () => {
  it.each(['[0.1, -2, 3e-2]', '0.1, -2, 3e-2', '0.1 -2\n3e-2'])('should read %j', (text) => {
    expect(parseVector(text, 3)).toEqual({ value: [0.1, -2, 0.03] });
  });

  it('should refuse text, an empty list and a wrong number of values', () => {
    expect(parseVector('1, a', 2).error).toBe('Enter numbers separated by commas.');
    expect(parseVector('[]', 2).error).toBe('Enter the numbers of the vector.');
    expect(parseVector('1', 2).error).toBe('The index needs 2 numbers. You entered 1.');
  });
});

describe('parseJsonObject', () => {
  it('should treat empty text as no object', () => {
    expect(parseJsonObject(' ')).toEqual({ value: null });
  });

  it.each(['[1]', '"a"', 'null', '{'])('should refuse %s', (text) => {
    expect(parseJsonObject(text).error).toMatch(/Enter a JSON object/);
  });
});

describe('formatMetadata', () => {
  it('should show a dash for a vector without metadata', () => {
    expect(formatMetadata({})).toBe('-');
    expect(formatMetadata(null)).toBe('-');
    expect(formatMetadata({ genre: 'drama' })).toBe('{"genre":"drama"}');
  });
});
