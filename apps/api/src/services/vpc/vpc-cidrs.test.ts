import { describe, expect, it } from 'vitest';
import { alignIpv4Cidr } from './vpc-cidrs.js';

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
