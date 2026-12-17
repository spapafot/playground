import { describe, expect, it } from 'vitest';

import { fromIso, isDateTimeComplete, toLocalDateTime, utcToIso } from './date-time-value';

describe('date time value', () => {
  it.each([
    [{ date: '2026-12-08', time: '09:30' }, '2026-12-08T09:30:00'],
    [{ date: '2026-12-08', time: '09:30:15' }, '2026-12-08T09:30:15'],
  ])('should write %o with seconds', (value, expected) => {
    expect(toLocalDateTime(value)).toBe(expected);
    expect(utcToIso(value)).toBe(`${expected}Z`);
  });

  it.each([
    [{ date: '2026-12-08', time: '09:30' }, true],
    [{ date: '2026-12-08', time: '' }, false],
    [{ date: '2026-12', time: '09:30' }, false],
  ])('should tell whether %o is complete', (value, expected) => {
    expect(isDateTimeComplete(value)).toBe(expected);
  });

  it('should split an ISO date and drop the milliseconds', () => {
    expect(fromIso('2026-12-08T09:30:15.123Z')).toEqual({ date: '2026-12-08', time: '09:30:15' });
    expect(fromIso(null)).toEqual({ date: '', time: '' });
  });
});
