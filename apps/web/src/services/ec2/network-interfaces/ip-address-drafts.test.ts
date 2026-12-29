import { describe, expect, it } from 'vitest';

import {
  addedAddressErrors,
  addressCountAfter,
  DUPLICATE_ADDRESS_ERROR,
  toIpAddressChange,
  validateNewIpv4,
  validateNewIpv6,
} from './ip-address-drafts';

describe('validateNewIpv4', () => {
  it('should accept an address in the subnet and any address while the subnet is unknown', () => {
    expect(validateNewIpv4('172.31.15.254', '172.31.0.0/20')).toBeNull();
    expect(validateNewIpv4('10.0.0.1', null)).toBeNull();
  });

  it('should refuse other text and addresses outside the subnet', () => {
    expect(validateNewIpv4('172.31.0', '172.31.0.0/20')).toMatch(/Enter an IPv4 address/);
    expect(validateNewIpv4('172.31.0.300', '172.31.0.0/20')).toMatch(/Enter an IPv4 address/);
    expect(validateNewIpv4('172.31.16.1', '172.31.0.0/20')).toMatch(/subnet's range/);
  });
});

describe('validateNewIpv6', () => {
  it('should tell IPv6 addresses from other text', () => {
    expect(validateNewIpv6('2001:db8::10')).toBeNull();
    expect(validateNewIpv6('172.31.0.10')).toMatch(/Enter an IPv6 address/);
    expect(validateNewIpv6('2001:db8::/64')).toMatch(/Enter an IPv6 address/);
    expect(validateNewIpv6('2001:db8:::1')).toMatch(/Enter an IPv6 address/);
  });
});

describe('addedAddressErrors', () => {
  it('should report repeated addresses and leave empty rows to EC2', () => {
    // Arrange
    const family = { unassigned: [], added: ['', '10.0.0.5', '10.0.0.6', ' 10.0.0.6', ''] };

    // Act
    const errors = addedAddressErrors(family, ['10.0.0.5'], () => null);

    // Assert
    expect(errors).toEqual([null, DUPLICATE_ADDRESS_ERROR, null, DUPLICATE_ADDRESS_ERROR, null]);
  });
});

describe('toIpAddressChange', () => {
  it('should split the new rows into chosen addresses and a count', () => {
    // Arrange
    const ipv4 = { unassigned: ['10.0.0.5'], added: [' 10.0.0.7 ', '', ''] };
    const ipv6 = { unassigned: ['2001:db8::5'], added: ['2001:db8::7', ''] };

    // Act
    const change = toIpAddressChange({ ipv4, ipv6, allowReassignment: true });

    // Assert
    expect(change).toEqual({
      unassignIpv4: ['10.0.0.5'],
      assignIpv4: ['10.0.0.7'],
      assignIpv4Count: 2,
      unassignIpv6: ['2001:db8::5'],
      assignIpv6: ['2001:db8::7'],
      assignIpv6Count: 1,
      allowReassignment: true,
    });
    expect(addressCountAfter(ipv4, 2)).toBe(4);
  });
});
