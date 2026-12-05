import { describe, expect, it } from 'vitest';

import {
  bytesToGiB,
  formatDetailDate,
  formatDetailDateWithAge,
  formatElapsedTime,
  formatGiB,
  formatListDate,
  formatStateLabel,
  formatValue,
} from './ec2-format';

const ATHENS = 'Europe/Athens';
const LAUNCH_TIME = '2026-11-14T17:57:27.000Z';
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function ago(milliseconds: number): number {
  return Date.parse(LAUNCH_TIME) + milliseconds;
}

describe('formatListDate', () => {
  it('should format a time like the instance list', () => {
    expect(formatListDate(LAUNCH_TIME, ATHENS)).toBe('2026/11/14 19:57 GMT+2');
  });

  it('should write a half-hour offset with its minutes', () => {
    expect(formatListDate(LAUNCH_TIME, 'Asia/Kolkata')).toBe('2026/11/14 23:27 GMT+5:30');
  });

  it('should show "-" for a missing or invalid time', () => {
    expect(formatListDate(null)).toBe('-');
    expect(formatListDate('not a date')).toBe('-');
  });
});

describe('formatDetailDate', () => {
  it('should format a time like the instance details with the long zone name', () => {
    expect(formatDetailDate(LAUNCH_TIME, ATHENS)).toBe(
      'Sat Nov 14 2026 19:57:27 GMT+0200 (Eastern European Standard Time)',
    );
  });

  it('should write UTC as GMT+0000', () => {
    expect(formatDetailDate(LAUNCH_TIME, 'UTC')).toBe(
      'Sat Nov 14 2026 17:57:27 GMT+0000 (Coordinated Universal Time)',
    );
  });
});

describe('formatElapsedTime', () => {
  it.each([
    [10 * 1000, 'less than a minute'],
    [60 * 1000, '1 minute'],
    [3 * MINUTE_MS, '3 minutes'],
    [50 * MINUTE_MS, 'about 1 hour'],
    [5 * HOUR_MS, 'about 5 hours'],
    [30 * HOUR_MS, '1 day'],
    [4 * DAY_MS, '4 days'],
    [65 * DAY_MS, '2 months'],
    [800 * DAY_MS, '2 years'],
  ])('should describe %i ms as "%s"', (elapsed, expected) => {
    expect(formatElapsedTime(LAUNCH_TIME, ago(elapsed))).toBe(expected);
  });

  it('should treat a time in the future as less than a minute', () => {
    expect(formatElapsedTime(LAUNCH_TIME, ago(-HOUR_MS))).toBe('less than a minute');
  });
});

describe('formatDetailDateWithAge', () => {
  it('should add the elapsed time in parentheses', () => {
    expect(formatDetailDateWithAge(LAUNCH_TIME, ago(3 * MINUTE_MS), ATHENS)).toBe(
      'Sat Nov 14 2026 19:57:27 GMT+0200 (Eastern European Standard Time) (3 minutes)',
    );
  });

  it('should show only "-" when the time is missing', () => {
    expect(formatDetailDateWithAge(undefined)).toBe('-');
  });
});

describe('formatValue', () => {
  it('should show "-" for missing values and text for the others', () => {
    expect(formatValue(null)).toBe('-');
    expect(formatValue('')).toBe('-');
    expect(formatValue(0)).toBe('0');
    expect(formatValue(false)).toBe('false');
    expect(formatValue('x86_64')).toBe('x86_64');
  });
});

describe('sizes', () => {
  it('should convert bytes to GiB and format GiB sizes', () => {
    expect(bytesToGiB(8 * 1024 ** 3)).toBe(8);
    expect(formatGiB(8)).toBe('8 GiB');
    expect(formatGiB(0.5)).toBe('0.5 GiB');
    expect(formatGiB(null)).toBe('-');
  });
});

describe('formatStateLabel', () => {
  it('should capitalise the first letter as the console does', () => {
    expect(formatStateLabel('running')).toBe('Running');
    expect(formatStateLabel('shutting-down')).toBe('Shutting-down');
    expect(formatStateLabel('in-use')).toBe('In-use');
    expect(formatStateLabel(undefined)).toBe('-');
  });
});
