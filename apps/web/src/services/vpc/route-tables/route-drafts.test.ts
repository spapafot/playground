import { describe, expect, it } from 'vitest';

import { formatRouteOrigin } from './route-display';
import {
  DESTINATION_DUPLICATE_ERROR,
  DESTINATION_INVALID_ERROR,
  DESTINATION_REQUIRED_ERROR,
  isRouteDestination,
  newRouteDraft,
  TARGET_REQUIRED_ERROR,
  targetOptionsFor,
  toRouteDraft,
  toRouteInputs,
  validateRouteDrafts,
  type RouteDraft,
} from './route-drafts';
import { ENDPOINT_ROUTE, IGW_ROUTE, route, TARGETS } from './route-table-test-data';

function editable(destination: string, changes: Partial<RouteDraft> = {}): RouteDraft {
  return {
    ...newRouteDraft(),
    destination,
    targetType: 'internet-gateway',
    targetId: 'igw-0a',
    ...changes,
  };
}

describe('route-drafts', () => {
  describe('toRouteDraft', () => {
    it('should make the local and endpoint routes read-only and the gateway route editable', () => {
      // Act
      const drafts = [route(), ENDPOINT_ROUTE, IGW_ROUTE].map(toRouteDraft);

      // Assert
      expect(drafts.map((draft) => draft.readOnly)).toEqual([true, true, false]);
      expect(drafts[2]).toMatchObject({ targetType: 'internet-gateway', targetId: 'igw-0a' });
    });
  });

  describe('isRouteDestination', () => {
    it('should accept any aligned IPv4 block and IPv6 blocks', () => {
      // Act and Assert
      expect(isRouteDestination('0.0.0.0/0')).toBe(true);
      expect(isRouteDestination('192.168.1.0/24')).toBe(true);
      expect(isRouteDestination('::/0')).toBe(true);
      expect(isRouteDestination('2600:1f00::/56')).toBe(true);
      expect(isRouteDestination('10.0.0.1/16')).toBe(false);
      expect(isRouteDestination('everywhere')).toBe(false);
    });
  });

  describe('validateRouteDrafts', () => {
    it('should ask for a destination, a valid block and a target', () => {
      // Act
      const errors = validateRouteDrafts([
        editable(''),
        editable('10.0.0.1/16'),
        editable('10.1.0.0/16', { targetId: null }),
      ]);

      // Assert
      expect(errors.map((error) => error.destination)).toEqual([
        DESTINATION_REQUIRED_ERROR,
        DESTINATION_INVALID_ERROR,
        undefined,
      ]);
      expect(errors[2]?.targetId).toBe(TARGET_REQUIRED_ERROR);
    });

    it('should flag a destination that a read-only route or an earlier row uses', () => {
      // Act
      const errors = validateRouteDrafts([
        toRouteDraft(route()),
        editable('10.0.0.0/16'),
        editable('0.0.0.0/0'),
        editable('0.0.0.0/0'),
      ]);

      // Assert
      expect(errors.map((error) => error.destination)).toEqual([
        undefined,
        DESTINATION_DUPLICATE_ERROR,
        undefined,
        DESTINATION_DUPLICATE_ERROR,
      ]);
    });
  });

  describe('toRouteInputs', () => {
    it('should send only the editable rows, trimmed', () => {
      // Act
      const inputs = toRouteInputs([toRouteDraft(route()), editable(' 0.0.0.0/0 ')]);

      // Assert
      expect(inputs).toEqual([
        { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
      ]);
    });
  });

  describe('targetOptionsFor', () => {
    it("should list the VPC's resources of the type and keep a saved target that is gone", () => {
      // Act
      const instances = targetOptionsFor(TARGETS, 'instance', null);
      const withGone = targetOptionsFor(TARGETS, 'nat-gateway', 'nat-0gone');

      // Assert
      expect(instances.map((option) => option.id)).toEqual(['i-0a']);
      expect(withGone.map((option) => option.id)).toEqual(['nat-0a', 'nat-0gone']);
      expect(targetOptionsFor(TARGETS, null, null)).toEqual([]);
    });
  });

  describe('formatRouteOrigin', () => {
    it('should split the origin into words as captured', () => {
      // Act and Assert
      expect(formatRouteOrigin('CreateRouteTable')).toBe('Create Route Table');
      expect(formatRouteOrigin('CreateRoute')).toBe('Create Route');
      expect(formatRouteOrigin(null)).toBe('-');
    });
  });
});
