import { describe, expect, it } from 'vitest';

import {
  formatDateTime,
  countUtf8Bytes,
  formatByteCount,
  formatEnabled,
  formatIsoMinute,
  formatKibibytes,
  formatNumericAttribute,
  formatRegion,
} from './format';

describe('formatDateTime', () => {
  it('should return a dash when the date is missing', () => {
    expect(formatDateTime(null)).toBe('-');
  });

  it('should return a dash when the date cannot be parsed', () => {
    expect(formatDateTime('not a date')).toBe('-');
  });

  it('should include the long date, the time and the UTC offset', () => {
    // Act
    const formatted = formatDateTime('2026-11-14T08:41:22.000Z');

    // Assert
    expect(formatted).toMatch(/^November 1[345], 2026, \d{2}:41:22 \(UTC[+-]\d{2}:\d{2}\)$/);
  });
});

describe('formatNumericAttribute', () => {
  it('should format the parsed number when the attribute is numeric', () => {
    expect(formatNumericAttribute('262144', formatKibibytes)).toBe('256 KiB');
  });

  it('should return a dash when the attribute is missing', () => {
    expect(formatNumericAttribute(undefined, formatKibibytes)).toBe('-');
  });
});

describe('formatRegion', () => {
  it('should prefix the region name when the region is known', () => {
    expect(formatRegion('us-east-1')).toBe('US East (N. Virginia) us-east-1');
  });

  it('should return the code when the region is unknown', () => {
    expect(formatRegion('xx-test-9')).toBe('xx-test-9');
  });
});

describe('formatEnabled', () => {
  it('should return a dash when the setting does not apply', () => {
    expect(formatEnabled(null)).toBe('-');
  });

  it('should return Enabled when the setting is on', () => {
    expect(formatEnabled(true)).toBe('Enabled');
  });
});

describe('formatIsoMinute', () => {
  it('should format local time to the minute with the UTC offset', () => {
    expect(formatIsoMinute('2026-11-14T08:41:22.000Z')).toMatch(
      /^2026-11-1[345]T\d{2}:41[+-]\d{2}:\d{2}$/,
    );
  });

  it('should return a dash when the date is missing', () => {
    expect(formatIsoMinute(null)).toBe('-');
  });
});

describe('formatByteCount', () => {
  it('should use the singular for one byte', () => {
    expect(formatByteCount(1)).toBe('1 byte');
  });

  it('should count multi-byte characters by their UTF-8 size', () => {
    expect(formatByteCount(countUtf8Bytes('h\u00e9llo'))).toBe('6 bytes');
  });
});
