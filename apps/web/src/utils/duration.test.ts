import { describe, expect, it } from 'vitest';

import {
  durationToSeconds,
  formatDurationWithUnit,
  parseWholeNumber,
  secondsToDuration,
} from './duration';

describe('parseWholeNumber', () => {
  it('should return the number when the text is a whole number', () => {
    expect(parseWholeNumber(' 42 ')).toBe(42);
  });

  it.each(['', '1.5', '-3', 'abc'])('should return null for "%s"', (text) => {
    expect(parseWholeNumber(text)).toBeNull();
  });
});

describe('durationToSeconds', () => {
  it('should multiply the amount by the unit', () => {
    expect(durationToSeconds({ amount: '4', unit: 'days' })).toBe(345600);
  });

  it('should return null when the amount is not a whole number', () => {
    expect(durationToSeconds({ amount: '', unit: 'seconds' })).toBeNull();
  });
});

describe('secondsToDuration', () => {
  it('should pick the largest allowed unit that divides evenly', () => {
    expect(secondsToDuration(7200, ['seconds', 'minutes', 'hours'])).toEqual({
      amount: '2',
      unit: 'hours',
    });
  });

  it('should skip units that are not allowed', () => {
    expect(secondsToDuration(7200, ['seconds', 'minutes'])).toEqual({
      amount: '120',
      unit: 'minutes',
    });
  });

  it('should keep seconds when no larger unit divides evenly', () => {
    expect(secondsToDuration(45, ['seconds', 'minutes'])).toEqual({
      amount: '45',
      unit: 'seconds',
    });
  });
});

describe('formatDurationWithUnit', () => {
  it.each([
    [0, '0 Seconds'],
    [30, '30 Seconds'],
    [345600, '4 Days'],
    [1209600, '14 Days'],
    [3600, '1 Hour'],
    [90, '90 Seconds'],
  ])('should format %i seconds as "%s"', (seconds, expected) => {
    expect(formatDurationWithUnit(seconds)).toBe(expected);
  });
});
