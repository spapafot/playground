import { describe, expect, it } from 'vitest';

import {
  capacityFormValues,
  type CapacityFormErrors,
  iopsConstraint,
  type LaunchDraft,
  validateCapacityForm,
  type VolumeSettingsDraft,
} from './capacity-form';
import { createProvider, RESERVATION_ID } from './capacity-test-data';

const GROUP_ARN = 'arn:aws:resource-groups:us-east-1:000000000000:group/lc-group';
const values = capacityFormValues('lc-role', createProvider());

function rootVolumeErrors(
  settings: Partial<VolumeSettingsDraft>,
): CapacityFormErrors['rootVolume'] {
  const rootVolume = { ...values.rootVolume, ...settings };
  return validateCapacityForm({ ...values, rootVolume }).rootVolume;
}

function reservationErrors(settings: Partial<LaunchDraft>): (string | null)[] {
  const { launch } = validateCapacityForm({ ...values, launch: { ...values.launch, ...settings } });
  return [launch.reservationPreference, launch.reservationId, launch.reservationGroupArn];
}

describe('The checks of a capacity provider', () => {
  it.each([
    ['gp3', '3,000', '80,000', 3000, 80_000],
    ['io1', '100', '64,000', 100, 64_000],
    ['io2', '100', '256,000', 100, 256_000],
  ] as const)(
    'should take the IOPS that the hint names for %s, and no others',
    (type, least, most, minimum, maximum) => {
      const range = `whole number from ${least} to ${most}`;
      expect(iopsConstraint(type)).toBe(`A ${range} for ${type}.`);
      for (const iops of [minimum, maximum]) {
        expect(rootVolumeErrors({ type, iops: String(iops) }).iops).toBeNull();
      }
      for (const iops of [minimum - 1, maximum + 1]) {
        expect(rootVolumeErrors({ type, iops: String(iops) }).iops).toBe(`Enter a ${range}.`);
      }
    },
  );

  it('should refuse IOPS and throughput for a type that takes none', () => {
    expect(rootVolumeErrors({ type: 'st1', iops: '3000', throughput: '125' })).toMatchObject({
      iops: 'Empty this field. st1 volumes take no IOPS.',
      throughput: 'Empty this field. st1 volumes take no throughput.',
    });
  });

  it.each(['open', 'none'] as const)(
    'should refuse the preference %s with a reservation or a group',
    (reservationPreference) => {
      const refused = [expect.stringMatching(/^Choose Capacity Reservations only/), null, null];
      expect(reservationErrors({ reservationPreference, reservationId: RESERVATION_ID })).toEqual(
        refused,
      );
      expect(reservationErrors({ reservationPreference, reservationGroupArn: GROUP_ARN })).toEqual(
        refused,
      );
      expect(reservationErrors({ reservationPreference })).toEqual([null, null, null]);
    },
  );

  it.each(['', 'capacity-reservations-only'] as const)(
    'should take one reservation or one group with the preference "%s", but not both',
    (reservationPreference) => {
      const [reservationId, reservationGroupArn] = [RESERVATION_ID, GROUP_ARN];
      const none = [null, null, null];
      expect(reservationErrors({ reservationPreference, reservationId })).toEqual(none);
      expect(reservationErrors({ reservationPreference, reservationGroupArn })).toEqual(none);
      expect(
        reservationErrors({ reservationPreference, reservationId, reservationGroupArn }),
      ).toEqual([null, null, 'Enter a Capacity Reservation ID or a resource group ARN, not both.']);
    },
  );
});
