import { describe, expect, it } from 'vitest';

import { CIDR_SIZE_ERROR } from '../components/cidr';
import {
  CIDR_REQUIRED_ERROR,
  cidrPlaceholder,
  hasDraftErrors,
  NAME_TOO_LONG_ERROR,
  newSubnetDraft,
  toNewSubnetInput,
  validateSubnetDrafts,
  type SubnetDraft,
  type VpcBlocks,
} from './subnet-drafts';

const VPC_IPV6 = '2600:1f00:4:f00::/56';
const VPC_BLOCKS: VpcBlocks = { ipv4: ['10.0.0.0/16', '10.1.0.0/16'], ipv6: [VPC_IPV6] };

function draft(cidrBlock: string, changes: Partial<SubnetDraft> = {}): SubnetDraft {
  return { ...newSubnetDraft(), cidrBlock, ...changes };
}

describe('subnet-drafts', () => {
  describe('validateSubnetDrafts', () => {
    it('should accept blocks inside the VPC that do not overlap', () => {
      // Act
      const errors = validateSubnetDrafts([draft('10.0.0.0/24'), draft('10.0.1.0/24')], VPC_BLOCKS);

      // Assert
      expect(hasDraftErrors(errors)).toBe(false);
    });

    it('should ask for a block, the /16-/28 size and a block inside the VPC', () => {
      // Act
      const errors = validateSubnetDrafts(
        [draft(''), draft('10.0.0.0/29'), draft('10.2.0.0/24')],
        VPC_BLOCKS,
      );

      // Assert
      expect(errors.map((error) => error.cidrBlock)).toEqual([
        CIDR_REQUIRED_ERROR,
        CIDR_SIZE_ERROR,
        'The subnet CIDR block must be within the VPC CIDR block 10.0.0.0/16.',
      ]);
    });

    it('should flag only the later of two overlapping sections', () => {
      // Act
      const errors = validateSubnetDrafts(
        [draft('10.0.0.0/24'), draft('10.0.0.128/25')],
        VPC_BLOCKS,
      );

      // Assert
      expect(errors[0]?.cidrBlock).toBeUndefined();
      expect(errors[1]?.cidrBlock).toBe(
        'This CIDR block overlaps with the CIDR block of subnet 1.',
      );
    });

    it('should check a subnet against the VPC block it was given', () => {
      // Act
      const errors = validateSubnetDrafts(
        [
          draft('10.1.0.0/24', { vpcCidrBlock: '10.1.0.0/16' }),
          draft('10.0.0.0/24', { vpcCidrBlock: '10.1.0.0/16' }),
        ],
        VPC_BLOCKS,
      );

      // Assert
      expect(errors.map((error) => error.cidrBlock)).toEqual([
        undefined,
        'The subnet CIDR block must be within the VPC CIDR block 10.1.0.0/16.',
      ]);
    });

    it('should check the IPv6 block only for subnets with IPv6', () => {
      // Arrange
      const withIpv6 = (cidrBlock: string, ipv6CidrBlock: string) =>
        draft(cidrBlock, { vpcIpv6CidrBlock: VPC_IPV6, ipv6CidrBlock });

      // Act
      const errors = validateSubnetDrafts(
        [
          draft('10.0.0.0/24', { ipv6CidrBlock: 'ignored' }),
          withIpv6('10.0.1.0/24', '2600:1f00:4:f01::/64'),
          withIpv6('10.0.2.0/24', '2600:1F00:4:F01::1/64'),
          withIpv6('10.0.3.0/24', '2600:1f00:4:f02::/60'),
          withIpv6('10.0.4.0/24', '2001:db8::/64'),
        ],
        VPC_BLOCKS,
      );

      // Assert
      expect(errors.map((error) => error.ipv6CidrBlock)).toEqual([
        undefined,
        undefined,
        'Subnet 2 uses this CIDR block.',
        'The size of an IPv6 subnet CIDR block must be /64.',
        `The subnet CIDR block must be within the VPC CIDR block ${VPC_IPV6}.`,
      ]);
      expect(hasDraftErrors([{ tags: [], ipv6CidrBlock: 'wrong' }])).toBe(true);
    });

    it('should refuse names over 256 characters and repeated tag keys', () => {
      // Act
      const [errors] = validateSubnetDrafts(
        [
          draft('10.0.0.0/24', {
            name: 'x'.repeat(257),
            tags: [
              { key: 'team', value: 'a' },
              { key: 'team', value: 'b' },
            ],
          }),
        ],
        VPC_BLOCKS,
      );

      // Assert
      expect(errors?.name).toBe(NAME_TOO_LONG_ERROR);
      expect(errors?.tags).toEqual([null, 'Tag keys must be unique.']);
    });
  });

  describe('cidrPlaceholder', () => {
    it('should use the VPC block with a /20, or the VPC size when it is smaller', () => {
      // Act and Assert
      expect(cidrPlaceholder('172.31.0.0/16')).toBe('172.31.0.0/20');
      expect(cidrPlaceholder('10.5.4.0/24')).toBe('10.5.4.0/24');
    });
  });

  describe('toNewSubnetInput', () => {
    it('should trim the values and leave out an empty name and No preference', () => {
      // Act
      const input = toNewSubnetInput(
        draft(' 10.0.0.0/24 ', { name: '  ', tags: [{ key: ' team ', value: 'blue' }] }),
      );

      // Assert
      expect(input).toEqual({
        name: undefined,
        availabilityZone: undefined,
        cidrBlock: '10.0.0.0/24',
        tags: [{ key: 'team', value: 'blue' }],
      });
    });
  });
});
