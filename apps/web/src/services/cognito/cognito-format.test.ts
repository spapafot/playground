import { describe, expect, it } from 'vitest';

import { formatCognitoDateTime, formatCognitoTimeAgo } from './cognito-format';

const NOW = new Date('2026-11-20T12:00:00.000Z');
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function daysBefore(days: number): string {
  return new Date(NOW.getTime() - days * MS_PER_DAY).toISOString();
}

describe('formatCognitoTimeAgo', () => {
  it('should use the units the user pools list shows', () => {
    expect(formatCognitoTimeAgo(new Date(NOW.getTime() - 10_000).toISOString(), NOW)).toBe(
      'a few seconds ago',
    );
    expect(formatCognitoTimeAgo(daysBefore(3), NOW)).toBe('3 days ago');
    expect(formatCognitoTimeAgo(daysBefore(8), NOW)).toBe('a week ago');
    expect(formatCognitoTimeAgo(daysBefore(14), NOW)).toBe('2 weeks ago');
    expect(formatCognitoTimeAgo(daysBefore(90), NOW)).toBe('3 months ago');
    expect(formatCognitoTimeAgo(daysBefore(800), NOW)).toBe('2 years ago');
  });

  it('should show "-" without a date', () => {
    expect(formatCognitoTimeAgo(null, NOW)).toBe('-');
  });
});

describe('formatCognitoDateTime', () => {
  it('should write the date, the 24-hour time and the GMT offset', () => {
    const formatted = formatCognitoDateTime('2026-11-08T16:46:00.000Z');

    expect(formatted).toMatch(/^November \d{1,2}, 2026 at \d{2}:\d{2} GMT([+-]\d{1,2}(:\d{2})?)?$/);
  });

  it('should show "-" for an invalid date', () => {
    expect(formatCognitoDateTime('not a date')).toBe('-');
  });
});
