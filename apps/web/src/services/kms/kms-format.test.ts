import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  formatAliases,
  formatDays,
  formatKeyState,
  formatKeyType,
  formatKeyUsage,
  formatKmsDateTime,
  formatOrigin,
  formatRegionality,
  formatRotationType,
} from './kms-format';
import { validateAlias, validateKeyTags } from './kms-validation';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('kms-format', () => {
  it.each([
    ['Enabled', 'Enabled'],
    ['PendingDeletion', 'Pending deletion'],
    ['PendingImport', 'Pending import'],
    ['', '-'],
  ])('should label the key state %j as %j', (state, label) => {
    expect(formatKeyState(state)).toBe(label);
  });

  it.each([
    ['SYMMETRIC_DEFAULT', 'Symmetric'],
    ['HMAC_256', 'Symmetric'],
    ['RSA_2048', 'Asymmetric'],
    ['', '-'],
  ])('should call the key spec %j %j', (spec, type) => {
    expect(formatKeyType(spec)).toBe(type);
  });

  it('should use the console wording for usage, origin and regionality', () => {
    expect(formatKeyUsage('ENCRYPT_DECRYPT')).toBe('Encrypt and decrypt');
    expect(formatKeyUsage('GENERATE_VERIFY_MAC')).toBe('Generate and verify MAC');
    expect(formatOrigin('AWS_KMS')).toBe('AWS KMS');
    expect(formatRegionality(false)).toBe('Single Region');
    expect(formatRotationType('ON_DEMAND')).toBe('On-demand');
  });

  it('should join aliases and show "-" without one', () => {
    expect(formatAliases(['orders', 'orders/backup'])).toBe('orders, orders/backup');
    expect(formatAliases([])).toBe('-');
  });

  it('should write days in the singular for one day', () => {
    expect(formatDays(1)).toBe('1 day');
    expect(formatDays(365)).toBe('365 days');
    expect(formatDays(null)).toBe('-');
  });

  it("should format dates as the console's key page does, in local time", () => {
    // Arrange: UTC+2, as in the capture
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-120);
    const date = new Date(2026, 10, 14, 13, 25);

    // Act
    const text = formatKmsDateTime(date.toISOString());

    // Assert
    expect(text).toBe('Nov 14, 2026 13:25 GMT+2');
  });

  it('should show "-" for a missing or invalid date', () => {
    expect(formatKmsDateTime(null)).toBe('-');
    expect(formatKmsDateTime('not a date')).toBe('-');
  });
});

describe('kms-validation', () => {
  it.each([
    ['', 'Enter an alias.'],
    ['a'.repeat(251), 'Use 250 characters or fewer.'],
    ['my key', 'Use only letters, numbers, slashes (/), underscores (_) and dashes (-).'],
    ['aws/orders', 'Alias names that begin with aws/ are reserved for AWS managed keys.'],
    ['alias/orders', 'Enter the alias without "alias/". KMS adds it.'],
    ['team/orders_key-1', null],
  ])('should answer the alias %j with %j', (alias, message) => {
    expect(validateAlias(alias)).toBe(message);
  });

  it('should refuse tag keys that start with aws:', () => {
    // Act
    const errors = validateKeyTags([
      { key: 'aws:team', value: 'a' },
      { key: 'team', value: 'a' },
      { key: '', value: 'b' },
    ]);

    // Assert
    expect(errors).toEqual(['Tag keys can\'t start with "aws:".', null, 'Enter a tag key.']);
  });
});
