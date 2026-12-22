import { describe, expect, it } from 'vitest';

import { formatIpv6Cidr, parseIpv6Address, parseIpv6Cidr } from './ipv6-cidr';

describe('parseIpv6Cidr and formatIpv6Cidr', () => {
  it.each([
    ['::/0', '::/0'],
    ['2001:DB8::/32', '2001:db8::/32'],
    ['2001:db8:0:0:1:0:0:1/64', '2001:db8::1:0:0:1/64'],
    ['1:2:3:4:5:6:7:8/128', '1:2:3:4:5:6:7:8/128'],
    ['1:2:3:0:5:6:7:8/128', '1:2:3:0:5:6:7:8/128'],
    ['fe80::1/10', 'fe80::1/10'],
    ['1::/16', '1::/16'],
  ])('should read %s and write it as %s', (text, expected) => {
    // Act
    const cidr = parseIpv6Cidr(text);

    // Assert
    expect(cidr && formatIpv6Cidr(cidr)).toBe(expected);
  });

  it.each([
    '',
    '::',
    '::/129',
    '::/',
    '::/0/0',
    '10.0.0.0/16',
    '1:2:3/64',
    '1::2::3/64',
    '1:2:3:4:5:6:7:8:9/64',
    '1:2:3:4::5:6:7:8/64',
    '12345::/16',
    'g::/16',
  ])('should refuse "%s"', (text) => {
    // Act and assert
    expect(parseIpv6Cidr(text)).toBeNull();
  });

  it('should keep all 128 bits of an address', () => {
    // Act and assert
    expect(parseIpv6Address('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff')).toBe(2n ** 128n - 1n);
  });
});
