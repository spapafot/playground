import { normalizeLambdaDate } from './lambda-common.js';
import { describe, expect, it } from 'vitest';

describe('normalizeLambdaDate', () => {
  it('should turn the Lambda "+0000" form into ISO 8601', () => {
    expect(normalizeLambdaDate('2026-11-14T17:12:16.268+0000')).toBe('2026-11-14T17:12:16.268Z');
  });

  it('should return null for a missing or invalid date', () => {
    expect(normalizeLambdaDate(undefined)).toBeNull();
    expect(normalizeLambdaDate('not a date')).toBeNull();
  });
});
