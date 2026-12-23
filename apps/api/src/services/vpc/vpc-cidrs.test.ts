import { describe, expect, it } from 'vitest';
import { alignIpv4Cidr, normalizeIpv6Address, normalizeIpv6Cidr } from './vpc-cidrs.js';

describe('alignIpv4Cidr', () => {
  it.each([
    ['10.1.0.5/16', '10.1.0.0/16'],
    ['172.31.255.255/12', '172.16.0.0/12'],
    ['192.168.1.130/25', '192.168.1.128/25'],
    ['203.0.113.7/32', '203.0.113.7/32'],
    ['203.0.113.7/0', '0.0.0.0/0'],
  ])('should turn %s into the network %s', (cidr, network) => {
    expect(alignIpv4Cidr(cidr)).toBe(network);
  });
});

describe('normalizeIpv6Address', () => {
  it.each([
    ['2001:0DB8:0:0:0:0:0:1', '2001:db8::1'],
    ['2001:db8:0:1:0:0:0:1', '2001:db8:0:1::1'],
    ['::', '::'],
  ])('should write %s as %s', (address, normalized) => {
    expect(normalizeIpv6Address(address)).toBe(normalized);
  });
});

describe('normalizeIpv6Cidr', () => {
  it.each([
    ['2001:0db8::/32', '2001:db8::/32'],
    ['2001:DB8:0:0:0:0:0:5/64', '2001:db8::/64'],
    ['2001:db8:1234:ffff::/60', '2001:db8:1234:fff0::/60'],
    ['1:2:3:4:5:6:7:8/128', '1:2:3:4:5:6:7:8/128'],
    ['0:0::0/0', '::/0'],
  ])('should write %s as %s', (cidr, normalized) => {
    expect(normalizeIpv6Cidr(cidr)).toBe(normalized);
  });
});
