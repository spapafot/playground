import { describe, expect, it } from 'vitest';

import {
  formatAcmDate,
  formatFailureReason,
  formatKeyAlgorithm,
  formatSignatureAlgorithm,
  statusDisplay,
} from './acm-format';
import { validationPollInterval } from './acm-queries';

describe('formatKeyAlgorithm', () => {
  it.each([
    ['RSA-2048', 'RSA 2048'],
    ['RSA_4096', 'RSA 4096'],
    ['EC-prime256v1', 'ECDSA P 256'],
    ['EC_secp384r1', 'ECDSA P 384'],
    ['EC-secp521r1', 'ECDSA P 521'],
    ['ED25519', 'ED25519'],
    [null, '-'],
  ])('should write %s as %s', (algorithm, text) => {
    expect(formatKeyAlgorithm(algorithm)).toBe(text);
  });
});

describe('formatSignatureAlgorithm', () => {
  it.each([
    ['SHA256WITHRSA', 'SHA-256 with RSA'],
    ['SHA384WITHECDSA', 'SHA-384 with ECDSA'],
    [null, '-'],
  ])('should write %s as %s', (algorithm, text) => {
    expect(formatSignatureAlgorithm(algorithm)).toBe(text);
  });
});

describe('formatAcmDate', () => {
  it('should leave out the leading zero of the offset', () => {
    expect(formatAcmDate('2026-12-01T10:00:00.000Z')).toMatch(
      /^December 1, 2026, \d\d:00:00 \(UTC[+-](?!0\d)\d{1,2}:\d\d\)$/,
    );
    expect(formatAcmDate(null)).toBe('-');
  });
});

describe('statusDisplay', () => {
  it('should show a status it does not know as it is', () => {
    expect(statusDisplay('SOMETHING_NEW')).toMatchObject({ type: 'info', text: 'SOMETHING_NEW' });
  });
});

describe('formatFailureReason', () => {
  it('should put the reason in words, and name one that it does not know', () => {
    expect(formatFailureReason('CAA_ERROR')).toMatch(/CAA record/);
    expect(formatFailureReason('OTHER')).toBe('The reason that ACM gave is OTHER.');
    expect(formatFailureReason(null)).toBe('ACM gave no reason.');
  });
});

describe('validationPollInterval', () => {
  const now = Date.parse('2026-12-01T10:00:00.000Z');
  const waiting = (createdAt: string) => ({ status: 'PENDING_VALIDATION' as const, createdAt });

  it('should not ask again when nothing waits for a validation', () => {
    expect(validationPollInterval([{ status: 'ISSUED', createdAt: null }], now)).toBe(false);
  });

  it('should ask often after a new request and rarely later', () => {
    const old = waiting('2026-12-01T09:00:00.000Z');

    expect(validationPollInterval([old, waiting('2026-12-01T09:59:30.000Z')], now)).toBe(2000);
    expect(validationPollInterval([old], now)).toBe(15_000);
  });
});
