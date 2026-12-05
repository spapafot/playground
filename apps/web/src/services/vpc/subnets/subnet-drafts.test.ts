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
} from './subnet-drafts';

function draft(cidrBlock: string, changes: Partial<SubnetDraft> = {}): SubnetDraft {
  return { ...newSubnetDraft(), cidrBlock, ...changes };
}

describe('subnet-drafts', () => {
  describe('validateSubnetDrafts', () => {
    it('should accept blocks inside the VPC that do not overlap', () => {
      // Act
      const errors = validateSubnetDrafts(
        [draft('10.0.0.0/24'), draft('10.0.1.0/24')],
        '10.0.0.0/16',
      );

      // Assert
      expect(hasDraftErrors(errors)).toBe(false);
    });

    it('should ask for a block, the /16-/28 size and a block inside the VPC', () => {
      // Act
      const errors = validateSubnetDrafts(
        [draft(''), draft('10.0.0.0/29'), draft('10.1.0.0/24')],
        '10.0.0.0/16',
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
        '10.0.0.0/16',
      );

      // Assert
      expect(errors[0]?.cidrBlock).toBeUndefined();
      expect(errors[1]?.cidrBlock).toBe(
        'This CIDR block overlaps with the CIDR block of subnet 1.',
      );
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
        '10.0.0.0/16',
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
