import { describe, expect, it } from 'vitest';

import {
  capacityNameError,
  countError,
  endDateError,
  findOffering,
  formatPrice,
  formatTerm,
  remainingDays,
  reservedInstanceIdError,
} from './reservations-format';
import { createOffering, ONE_YEAR, THREE_YEARS } from './reservations-test-data';

const DAY_SECONDS = 86_400;

describe('reservations format', () => {
  it.each([
    [ONE_YEAR, '1 year'],
    [THREE_YEARS, '3 years'],
    [DAY_SECONDS, '1 day'],
    [30 * DAY_SECONDS, '30 days'],
  ])('should show a term of %d seconds as "%s"', (seconds, expected) => {
    expect(formatTerm(seconds)).toBe(expected);
  });

  it('should keep the small digits of an hourly price', () => {
    expect(formatPrice(0.00594, 'USD')).toBe('$0.00594');
    expect(formatPrice(99.5, null)).toBe('$99.50');
  });

  it('should count the days that are left, down to 0', () => {
    const startTime = '2026-12-01T00:00:00Z';

    expect(
      remainingDays({ startTime, durationSeconds: ONE_YEAR }, new Date('2026-12-11T00:00:00Z')),
    ).toBe(355);
    expect(
      remainingDays({ startTime, durationSeconds: ONE_YEAR }, new Date('2028-12-01T00:00:00Z')),
    ).toBe(0);
    expect(remainingDays({ startTime: null, durationSeconds: ONE_YEAR }, new Date())).toBeNull();
  });

  it('should find an offering only when every term matches', () => {
    const offerings = [createOffering(), createOffering({ offeringId: 'multi', multiAZ: true })];
    const choice = {
      instanceClass: 'db.t3.micro',
      multiAZ: true,
      durationSeconds: ONE_YEAR,
      offeringType: 'No Upfront',
    };

    expect(findOffering(offerings, choice)?.offeringId).toBe('multi');
    expect(findOffering(offerings, { ...choice, durationSeconds: THREE_YEARS })).toBeUndefined();
  });

  it.each(['orders', 'a', 'orders-2027'])('should accept the capacity name "%s"', (name) => {
    expect(capacityNameError(name)).toBeNull();
  });

  it.each(['', 'Orders', 'dbcr-orders', 'orders--a', 'orders-', '1orders', 'a'.repeat(64)])(
    'should refuse the capacity name "%s"',
    (name) => {
      expect(capacityNameError(name)).not.toBeNull();
    },
  );

  it('should take an empty reservation ID, because RDS generates one', () => {
    expect(reservedInstanceIdError('')).toBeNull();
    expect(reservedInstanceIdError('Orders-1')).toBeNull();
    expect(reservedInstanceIdError('orders_1')).not.toBeNull();
    expect(reservedInstanceIdError('a'.repeat(255))).toBeNull();
    expect(reservedInstanceIdError('a'.repeat(256))).not.toBeNull();
  });

  it('should take whole numbers from 1', () => {
    expect(countError('1')).toBeNull();
    for (const text of ['', '0', '-1', '1.5']) expect(countError(text)).not.toBeNull();
  });

  it('should take only an end date in the future', () => {
    const now = new Date('2026-12-25T00:00:00Z');

    expect(endDateError('2026-12-26T00:00:00Z', now)).toBeNull();
    expect(endDateError('2026-12-24T00:00:00Z', now)).toBe('The end date must be in the future.');
    expect(endDateError(null, now)).toBe('Enter a date and a time.');
  });
});
