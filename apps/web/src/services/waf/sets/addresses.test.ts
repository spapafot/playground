import { describe, expect, it } from 'vitest';

import { findAddressesError, isAddress, parseLines } from './addresses';

describe('isAddress', () => {
  it.each(['192.0.2.0/24', '192.0.2.44/32', '0.0.0.0/1'])('should take %s as IPv4', (text) => {
    expect(isAddress(text, 'IPV4')).toBe(true);
  });

  it.each([
    '192.0.2.1',
    '192.0.2.0/33',
    '192.0.2/24',
    '192.0.2.256/32',
    '0.0.0.0/0',
    '192.0.2.0/24/1',
    '2001:db8::/32',
    'example.com/32',
  ])('should refuse %s as IPv4', (text) => {
    expect(isAddress(text, 'IPV4')).toBe(false);
  });

  it.each(['2001:db8::/32', '::1/128', '2001:0db8:0000:0000:0000:0000:0000:0001/128'])(
    'should take %s as IPv6',
    (text) => {
      expect(isAddress(text, 'IPV6')).toBe(true);
    },
  );

  it.each(['2001:db8::', '2001:db8::/129', '2001:db8:::/32', '192.0.2.0/24', '::/0'])(
    'should refuse %s as IPv6',
    (text) => {
      expect(isAddress(text, 'IPV6')).toBe(false);
    },
  );
});

describe('findAddressesError', () => {
  it('should name the first wrong lines and count the others', () => {
    const addresses = ['192.0.2.0/24', 'a', 'b', 'c', 'd', 'e'];

    expect(findAddressesError(addresses, 'IPV4')).toContain('Not valid: a, b, c and 2 more');
  });

  it('should accept addresses of the chosen version', () => {
    expect(findAddressesError(parseLines(' 192.0.2.0/24 \n\n198.51.100.7/32\n'), 'IPV4')).toBe(
      undefined,
    );
  });
});
