import { describe, expect, it } from 'vitest';
import { toHostedZoneId, toNameKey, toReadableName } from './resource-names.js';

describe('toReadableName', () => {
  it.each([
    ['\\052.shop.test.', '*.shop.test'],
    ['at\\100x\\044\\057\\050.shop.test.', 'at@x$/(.shop.test'],
    ['_sip._tcp.shop.test.', '_sip._tcp.shop.test'],
    ['shop.test', 'shop.test'],
  ])('should show %s as %s', (escaped, readable) => {
    expect(toReadableName(escaped)).toBe(readable);
  });

  it('should read characters outside of ASCII as UTF-8', () => {
    expect(toReadableName('\\303\\251t\\303\\251.shop.test.')).toBe('été.shop.test');
  });

  it('should keep the code of bytes that are no UTF-8', () => {
    expect(toReadableName('\\351.shop.test.')).toBe('\\351.shop.test');
  });

  it('should keep the codes that would change the name or be invisible', () => {
    expect(toReadableName('a\\056b\\134c\\040d.shop.test.')).toBe('a\\056b\\134c\\040d.shop.test');
  });
});

describe('toNameKey', () => {
  it('should be the same for each way to write a name', () => {
    expect(toNameKey(' *.Shop.test')).toBe(toNameKey('\\052.shop.test.'));
  });
});

describe('toHostedZoneId', () => {
  it('should drop the prefix', () => {
    expect(toHostedZoneId('/hostedzone/Z1')).toBe('Z1');
  });
});
