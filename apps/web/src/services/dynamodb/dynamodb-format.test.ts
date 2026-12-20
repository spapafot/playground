import { describe, expect, it } from 'vitest';

import { formatUtcDateTime } from './dynamodb-format';

describe('formatUtcDateTime', () => {
  it('should format the time in UTC whatever the local time zone', () => {
    // Act
    const formatted = formatUtcDateTime('2026-12-19T23:30:05.000Z');

    // Assert
    expect(formatted).toBe('December 19, 2026, 23:30:05 (UTC)');
  });

  it('should show "-" for a missing or unreadable time', () => {
    // Act
    const results = [formatUtcDateTime(null), formatUtcDateTime('not a date')];

    // Assert
    expect(results).toEqual(['-', '-']);
  });
});
