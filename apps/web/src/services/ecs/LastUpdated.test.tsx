import { describe, expect, it } from 'vitest';

import { formatLastUpdated } from './LastUpdated';

describe('formatLastUpdated', () => {
  it('should format the last updated time without seconds and with the UTC offset', () => {
    const text = formatLastUpdated(new Date(2026, 10, 20, 11, 15, 42).getTime());

    expect(text).toMatch(/^November 20, 2026, 11:15 \(UTC[+-]\d{1,2}:\d{2}\)$/);
  });
});
