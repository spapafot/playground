import { describe, expect, it } from 'vitest';

import {
  formatEventTimestamp,
  formatLastEventTime,
  formatLogClass,
  formatMessageForDisplay,
  formatRetention,
  formatStoredBytes,
  formatTimeAgo,
  optionValueToRetention,
  retentionToOptionValue,
} from './logs-format';

const NOW = new Date('2026-11-14T12:00:00.000Z');

function secondsBefore(seconds: number): string {
  return new Date(NOW.getTime() - seconds * 1000).toISOString();
}

describe('formatRetention', () => {
  it('should name the periods the way the console lists them', () => {
    expect(formatRetention(null)).toBe('Never expire');
    expect(formatRetention(1)).toBe('1 day');
    expect(formatRetention(7)).toBe('1 week');
    expect(formatRetention(365)).toBe('12 months');
    expect(formatRetention(3653)).toBe('10 years');
  });

  it('should fall back to a day count when the period is not one of the options', () => {
    expect(formatRetention(8)).toBe('8 days');
  });
});

describe('retention option values', () => {
  it('should round-trip "Never expire" and day counts through the select value', () => {
    expect(optionValueToRetention(retentionToOptionValue(null))).toBeNull();
    expect(optionValueToRetention(retentionToOptionValue(30))).toBe(30);
  });
});

describe('formatLogClass', () => {
  it('should show Infrequent Access under its new console name', () => {
    expect(formatLogClass('STANDARD')).toBe('Standard');
    expect(formatLogClass('INFREQUENT_ACCESS')).toBe('Essentials');
    expect(formatLogClass('DELIVERY')).toBe('Delivery');
  });

  it('should show an unknown class as it is and a missing one as "-"', () => {
    expect(formatLogClass('ESSENTIALS')).toBe('ESSENTIALS');
    expect(formatLogClass('')).toBe('-');
  });
});

describe('formatStoredBytes', () => {
  it('should show bytes below one kilobyte and two decimals above it', () => {
    expect(formatStoredBytes(325)).toBe('325 B');
    expect(formatStoredBytes(133_878)).toBe('130.74 KB');
    expect(formatStoredBytes(9_112_125)).toBe('8.69 MB');
  });

  it('should show "-" when the size is unknown', () => {
    expect(formatStoredBytes(null)).toBe('-');
  });
});

describe('formatTimeAgo', () => {
  it('should describe recent and old dates in words', () => {
    expect(formatTimeAgo(secondsBefore(10), NOW)).toBe('a few seconds ago');
    expect(formatTimeAgo(secondsBefore(60), NOW)).toBe('a minute ago');
    expect(formatTimeAgo(secondsBefore(5 * 60), NOW)).toBe('5 minutes ago');
    expect(formatTimeAgo(secondsBefore(3 * 3600), NOW)).toBe('3 hours ago');
    expect(formatTimeAgo(secondsBefore(24 * 3600), NOW)).toBe('a day ago');
    expect(formatTimeAgo(secondsBefore(90 * 86400), NOW)).toBe('3 months ago');
    expect(formatTimeAgo(secondsBefore(800 * 86400), NOW)).toBe('2 years ago');
  });

  it('should show "-" without a date', () => {
    expect(formatTimeAgo(null, NOW)).toBe('-');
  });
});

describe('formatEventTimestamp', () => {
  it('should keep the milliseconds and the Z suffix in UTC', () => {
    expect(formatEventTimestamp('2026-11-14T14:50:45.440Z', 'utc')).toBe(
      '2026-11-14T14:50:45.440Z',
    );
  });

  it('should add the local offset in local time', () => {
    expect(formatEventTimestamp('2026-11-14T14:50:45.440Z', 'local')).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.440[+-]\d{2}:\d{2}$/,
    );
  });
});

describe('formatLastEventTime', () => {
  it('should show the UTC time to the second, as the stream list does', () => {
    expect(formatLastEventTime('2026-08-10T08:55:55.123Z')).toBe('2026-08-10 08:55:55 (UTC)');
  });

  it('should show "-" for a stream without events', () => {
    expect(formatLastEventTime(null)).toBe('-');
  });
});

describe('formatMessageForDisplay', () => {
  it('should pretty-print a message that is a JSON object', () => {
    expect(formatMessageForDisplay('{"level":"ERROR","code":42}')).toBe(
      '{\n  "level": "ERROR",\n  "code": 42\n}',
    );
  });

  it('should keep plain text and JSON-like text that does not parse as it is', () => {
    expect(formatMessageForDisplay('START RequestId: 1')).toBe('START RequestId: 1');
    expect(formatMessageForDisplay('{not json')).toBe('{not json');
    expect(formatMessageForDisplay('42')).toBe('42');
  });
});
