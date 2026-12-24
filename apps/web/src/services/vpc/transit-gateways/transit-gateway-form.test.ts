import { describe, expect, it } from 'vitest';

import {
  NEW_TRANSIT_GATEWAY,
  toTransitGatewaySettings,
  validateTransitGatewayCidrs,
} from './transit-gateway-form';

describe('validateTransitGatewayCidrs', () => {
  it('should accept IPv4 blocks up to /24 and IPv6 blocks up to /64', () => {
    // Act
    const errors = validateTransitGatewayCidrs(['10.99.0.0/24', '10.0.0.0/8', '2001:db8::/64']);

    // Assert
    expect(errors).toEqual([undefined, undefined, undefined]);
  });

  it('should explain what is wrong with each block', () => {
    // Act
    const errors = validateTransitGatewayCidrs([
      '10.99.0.0/25',
      '2001:db8::/80',
      '169.254.10.0/24',
      'office',
      '10.98.0.0/24',
      '10.98.0.7/24',
    ]);

    // Assert
    expect(errors).toEqual([
      'An IPv4 block is /24 or larger.',
      'An IPv6 block is /64 or larger.',
      'Enter a block outside of 169.254.0.0/16, which AWS uses itself.',
      'Enter a CIDR block such as 10.99.0.0/24 or 2001:db8::/64.',
      undefined,
      'This block is already in the list.',
    ]);
  });
});

describe('toTransitGatewaySettings', () => {
  it('should leave an empty ASN out and clear the host bits of the blocks', () => {
    // Act
    const settings = toTransitGatewaySettings({
      ...NEW_TRANSIT_GATEWAY,
      cidrBlocks: ['10.99.0.7/24'],
    });

    // Assert
    expect(settings).toEqual({
      ...NEW_TRANSIT_GATEWAY.options,
      description: '',
      cidrBlocks: ['10.99.0.0/24'],
    });
  });

  it('should answer null for an ASN outside of the private ranges', () => {
    // Act
    const settings = toTransitGatewaySettings({ ...NEW_TRANSIT_GATEWAY, amazonSideAsn: '100' });

    // Assert
    expect(settings).toBeNull();
  });
});
