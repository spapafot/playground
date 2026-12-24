import { describe, expect, it } from 'vitest';

import {
  firstFreeIpv6Subnet,
  formatIpv6Cidr,
  normalizeIpv6Cidr,
  parseIpv6Address,
  parseIpv6Cidr,
  stepIpv6Subnet,
  validateSubnetIpv6Cidr,
} from './ipv6-cidr';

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
    '::/00',
    '2001:db8::/032',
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

describe('IPv6 subnet blocks', () => {
  const VPC_CIDR = '2600:1f00:4:f00::/56';

  it('should step through the /64 blocks of the VPC and stop at its ends', () => {
    // Act and assert
    expect(stepIpv6Subnet('2600:1f00:4:f00::/64', 1, VPC_CIDR)).toBe('2600:1f00:4:f01::/64');
    expect(stepIpv6Subnet('2600:1f00:4:f0a::/64', -1, VPC_CIDR)).toBe('2600:1f00:4:f09::/64');
    expect(stepIpv6Subnet('2600:1f00:4:f00::/64', -1, VPC_CIDR)).toBeNull();
    expect(stepIpv6Subnet('2600:1f00:4:fff::/64', 1, VPC_CIDR)).toBeNull();
    expect(stepIpv6Subnet('::/64', -1, '::/0')).toBeNull();
    expect(stepIpv6Subnet('2600:1f00:4:f00::/60', 1, VPC_CIDR)).toBeNull();
    expect(stepIpv6Subnet('text', 1, VPC_CIDR)).toBeNull();
  });

  it('should suggest the first /64 that is free', () => {
    // Act and assert
    expect(firstFreeIpv6Subnet(VPC_CIDR, [])).toBe('2600:1f00:4:f00::/64');
    expect(
      firstFreeIpv6Subnet(VPC_CIDR, ['2600:1f00:4:f00::/64', '2600:1F00:4:F01::1/64', '']),
    ).toBe('2600:1f00:4:f02::/64');
    expect(firstFreeIpv6Subnet('2600:1f00:4:f00::/64', ['2600:1f00:4:f00::/64'])).toBeNull();
  });

  it('should write equal blocks the same way', () => {
    // Act and assert
    expect(normalizeIpv6Cidr(' 2600:1F00:4:F01::1/64 ')).toBe('2600:1f00:4:f01::/64');
    expect(normalizeIpv6Cidr(' text ')).toBe('text');
  });

  it.each([
    ['2600:1f00:4:f01::/64', null],
    ['2600:1f00:4:f01::', 'Enter an IPv6 CIDR block such as 2001:db8::/64.'],
    ['2600:1f00:4:f00::/56', 'The size of an IPv6 subnet CIDR block must be /64.'],
    [
      '2600:1f00:4:e00::/64',
      `The subnet CIDR block must be within the VPC CIDR block ${VPC_CIDR}.`,
    ],
  ])('should check the block %s', (text, expected) => {
    // Act and assert
    expect(validateSubnetIpv6Cidr(text, VPC_CIDR)).toBe(expected);
  });
});
