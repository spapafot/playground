import { describe, expect, it } from 'vitest';

import { cronError, DEFAULT_CRON } from './schedule-expression';

describe('cronError', () => {
  it.each([
    ['minutes', '77', 'Minutes takes values from 0 to 59.'],
    ['hours', '9-24', 'Hours takes values from 0 to 23.'],
    ['month', '0', 'Month takes values from 1 to 12.'],
    ['year', '1969', 'Year takes values from 1970 to 2199.'],
    ['minutes', '0/0', 'Minutes takes values from 0 to 59.'],
  ] as const)('should refuse %s %s', (field, value, message) => {
    expect(cronError({ ...DEFAULT_CRON, [field]: value })).toBe(message);
  });

  it.each([
    { minutes: '0/15', hours: '8-17', dayOfMonth: '?', dayOfWeek: 'MON-FRI' },
    { dayOfMonth: 'L', month: 'JAN,JUL' },
    { dayOfMonth: '?', dayOfWeek: '2#3' },
    { dayOfMonth: '15W', year: '2026-2030' },
  ])('should accept %o', (changes) => {
    expect(cronError({ ...DEFAULT_CRON, ...changes })).toBeUndefined();
  });
});
