import { describe, expect, it } from 'vitest';

import {
  alignCidr,
  CIDR_FORMAT_ERROR,
  CIDR_SIZE_ERROR,
  cidrsOverlap,
  containsCidr,
  defaultSubnetLayout,
  formatIpCount,
  formatIpv4Cidr,
  isAligned,
  isAssignableAddress,
  parseIpv4Cidr,
  stepAddress,
  stepPrefix,
  validateCidr,
  type Ipv4Cidr,
} from './cidr';

const VPC_BOUNDS = { minPrefix: 16, maxPrefix: 28 };

/** The stepped block as text, or null when the stepper is disabled. */
function text(value: Ipv4Cidr | null): string | null {
  return value ? formatIpv4Cidr(value) : null;
}

function cidr(text: string): Ipv4Cidr {
  const parsed = parseIpv4Cidr(text);
  if (!parsed) throw new Error(`bad test CIDR ${text}`);
  return parsed;
}

describe('cidr', () => {
  describe('parseIpv4Cidr and formatIpv4Cidr', () => {
    it.each(['10.0.0.0/08', '0.0.0.0/00', '010.0.0.0/8', '10.0.00.0/16'])(
      'should refuse the leading zero in %s, as the API does',
      (value) => {
        expect(parseIpv4Cidr(value)).toBeNull();
      },
    );

    it('should round-trip a block', () => {
      expect(formatIpv4Cidr(cidr('10.0.0.0/16'))).toBe('10.0.0.0/16');
      expect(formatIpv4Cidr(cidr('255.255.255.240/28'))).toBe('255.255.255.240/28');
      expect(formatIpv4Cidr(cidr(' 172.31.16.0/20 '))).toBe('172.31.16.0/20');
    });

    it.each(['10.0.0.0', '10.0.0/16', '256.0.0.0/16', '10.0.0.0/33', 'ten/16', ''])(
      'should reject %j',
      (text) => {
        expect(parseIpv4Cidr(text)).toBeNull();
      },
    );
  });

  describe('validateCidr', () => {
    it('should accept /16 to /28', () => {
      expect(validateCidr('10.0.0.0/16')).toBeNull();
      expect(validateCidr('10.0.0.0/28')).toBeNull();
    });

    it('should give the console constraint for other sizes', () => {
      expect(validateCidr('10.0.0.0/15')).toBe(CIDR_SIZE_ERROR);
      expect(validateCidr('10.0.0.0/29')).toBe(CIDR_SIZE_ERROR);
    });

    it('should explain the format for text that is not a block', () => {
      expect(validateCidr('10.0.0.0')).toBe(CIDR_FORMAT_ERROR);
    });
  });

  describe('alignment', () => {
    it('should clear host bits the way the emulator normalises a block', () => {
      expect(formatIpv4Cidr(alignCidr(cidr('10.248.65.5/24')))).toBe('10.248.65.0/24');
      expect(isAligned(cidr('10.0.0.1/16'))).toBe(false);
      expect(isAligned(cidr('10.0.0.0/16'))).toBe(true);
    });
  });

  describe('formatIpCount', () => {
    it('should count every address of the block, as the console does', () => {
      expect(formatIpCount(16)).toBe('65,536 IPs');
      expect(formatIpCount(20)).toBe('4,096 IPs');
      expect(formatIpCount(28)).toBe('16 IPs');
    });
  });

  describe('containsCidr and cidrsOverlap', () => {
    it('should tell whether a subnet lies inside the VPC', () => {
      expect(containsCidr(cidr('10.0.0.0/16'), cidr('10.0.16.0/20'))).toBe(true);
      expect(containsCidr(cidr('10.0.0.0/16'), cidr('10.1.0.0/20'))).toBe(false);
      expect(containsCidr(cidr('10.0.0.0/16'), cidr('10.0.0.0/15'))).toBe(false);
    });

    it('should detect overlapping blocks', () => {
      expect(cidrsOverlap(cidr('10.0.0.0/20'), cidr('10.0.8.0/24'))).toBe(true);
      expect(cidrsOverlap(cidr('10.0.0.0/20'), cidr('10.0.16.0/20'))).toBe(false);
    });
  });

  describe('stepAddress', () => {
    it('should move by one block of the current size', () => {
      expect(text(stepAddress(cidr('10.0.0.0/16'), 1, VPC_BOUNDS))).toBe('10.1.0.0/16');
      expect(text(stepAddress(cidr('10.0.16.0/20'), -1, VPC_BOUNDS))).toBe('10.0.0.0/20');
    });

    it('should stop at the edges of the address space', () => {
      expect(stepAddress(cidr('0.0.0.0/16'), -1, VPC_BOUNDS)).toBeNull();
      expect(stepAddress(cidr('255.255.0.0/16'), 1, VPC_BOUNDS)).toBeNull();
    });

    it('should keep a subnet inside its VPC', () => {
      const bounds = { ...VPC_BOUNDS, within: cidr('172.31.0.0/16') };

      expect(stepAddress(cidr('172.31.240.0/20'), 1, bounds)).toBeNull();
      expect(text(stepAddress(cidr('172.31.224.0/20'), 1, bounds))).toBe('172.31.240.0/20');
    });
  });

  describe('stepPrefix', () => {
    it('should disable "Next CIDR mask" at /16, as captured', () => {
      expect(stepPrefix(cidr('10.0.0.0/16'), -1, VPC_BOUNDS)).toBeNull();
      expect(text(stepPrefix(cidr('10.0.0.0/16'), 1, VPC_BOUNDS))).toBe('10.0.0.0/17');
    });

    it('should stop "Previous CIDR mask" at /28', () => {
      expect(stepPrefix(cidr('10.0.0.0/28'), 1, VPC_BOUNDS)).toBeNull();
    });

    it('should realign the address when the block grows', () => {
      expect(text(stepPrefix(cidr('10.0.16.0/20'), -1, VPC_BOUNDS))).toBe('10.0.0.0/19');
    });

    it('should not let a subnet grow beyond its VPC', () => {
      const bounds = { ...VPC_BOUNDS, within: cidr('10.0.0.0/20') };

      expect(stepPrefix(cidr('10.0.0.0/20'), -1, bounds)).toBeNull();
    });
  });

  describe('defaultSubnetLayout', () => {
    it('should match the captured layout for 10.0.0.0/16 with two AZs', () => {
      expect(defaultSubnetLayout(cidr('10.0.0.0/16'), 2, 2)).toEqual({
        publicCidrs: ['10.0.0.0/20', '10.0.16.0/20'],
        privateCidrs: ['10.0.128.0/20', '10.0.144.0/20'],
      });
    });

    it('should give smaller VPCs subnets of at most /28', () => {
      expect(defaultSubnetLayout(cidr('10.0.0.0/26'), 1, 2)).toEqual({
        publicCidrs: ['10.0.0.0/28'],
        privateCidrs: ['10.0.0.32/28', '10.0.0.48/28'],
      });
    });

    it('should return null when the subnets do not fit', () => {
      expect(defaultSubnetLayout(cidr('10.0.0.0/28'), 1, 1)).toBeNull();
    });

    it('should allow no subnets at all', () => {
      expect(defaultSubnetLayout(cidr('10.0.0.0/16'), 0, 0)).toEqual({
        publicCidrs: [],
        privateCidrs: [],
      });
    });
  });
});

describe('isAssignableAddress', () => {
  it.each([
    ['10.0.1.4', true],
    ['10.0.1.254', true],
    ['10.0.1.3', false],
    ['10.0.1.255', false],
    ['10.0.2.4', false],
    ['10.0.1', false],
  ])('should answer for %s in 10.0.1.0/24', (address, expected) => {
    // Act and assert
    expect(isAssignableAddress(address, '10.0.1.0/24')).toBe(expected);
  });
});
