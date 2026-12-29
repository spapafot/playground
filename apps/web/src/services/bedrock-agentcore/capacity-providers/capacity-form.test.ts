import { describe, expect, it } from 'vitest';

import {
  type CapacityFormErrors,
  duplicateFormValues,
  iopsConstraint,
  type LaunchDraft,
  validateCapacityForm,
  type VolumeSettingsDraft,
  withNestedVirtualization,
  withPersistentVolumeType,
  newVolume,
} from './capacity-form';
import { createProvider, RESERVATION_ID } from './capacity-test-data';

const GROUP_ARN = 'arn:aws:resource-groups:us-east-1:000000000000:group/lc-group';
const values = duplicateFormValues('lc-role', createProvider());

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
      const refused = [expect.stringMatching(/^Choose "Use reserved only"/), null, null];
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

  it('should name the second of two volumes with one name', () => {
    const [volume] = values.volumes;
    const { volumes } = validateCapacityForm({ ...values, volumes: [volume!, volume!] });
    expect(volumes.map(({ name }) => name)).toEqual([null, 'Names must be unique.']);
  });

  it('should take lifetimes from 1 minute to 14 days', () => {
    const errorOf = (amount: string, unit: 'seconds' | 'hours') =>
      validateCapacityForm({ ...values, maxLifetime: { amount, unit } }).maxLifetime;
    expect(errorOf('59', 'seconds')).toBe('Enter at least 1 minute.');
    expect(errorOf('60', 'seconds')).toBeNull();
    expect(errorOf('336', 'hours')).toBeNull();
    expect(errorOf('337', 'hours')).toBe('Enter at most 14 days (336 hours).');
  });
});

describe('Changes of the form', () => {
  it('should not name the defaults of gp3 when another volume type removes them', () => {
    const changed = withPersistentVolumeType(newVolume(), 'st1');
    expect(changed).toMatchObject({ iops: '', throughput: '', droppedNote: null });
    expect(withPersistentVolumeType(changed, 'gp3')).toMatchObject({
      iops: '3000',
      throughput: '125',
    });
  });

  it('should keep the other settings when nested virtualization is switched', () => {
    const propagatedTags = { team: 'support' };
    const enabled = withNestedVirtualization({ propagatedTags }, true);
    expect(enabled).toEqual({
      propagatedTags,
      cpuOptions: { nestedVirtualization: 'ENABLED' },
    });
    expect(withNestedVirtualization(enabled, false)).toEqual({ propagatedTags });
  });
});
