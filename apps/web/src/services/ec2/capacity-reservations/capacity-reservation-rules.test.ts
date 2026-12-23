import { describe, expect, it } from 'vitest';

import {
  blockDurationError,
  canReceiveCapacity,
  endDateError,
  isCommitted,
  reservationActions,
  reservationTypeLabel,
  startDateError,
} from './capacity-reservation-rules';
import { createReservation } from './reservations-test-data';

const NOW = Date.parse('2027-01-01T00:00:00Z');

describe('capacity reservation rules', () => {
  it('should allow every change of an active reservation with free capacity', () => {
    expect(reservationActions(createReservation())).toEqual({
      canModify: true,
      canSplit: true,
      canMove: true,
      canLend: true,
      canCancel: true,
    });
  });

  it('should keep one instance in the source of a split', () => {
    const { canSplit, canMove } = reservationActions(
      createReservation({ availableInstanceCount: 1 }),
    );
    expect([canSplit, canMove]).toEqual([false, true]);
  });

  it('should allow only the cancellation of a scheduled reservation', () => {
    expect(reservationActions(createReservation({ state: 'scheduled' }))).toEqual({
      canModify: false,
      canSplit: false,
      canMove: false,
      canLend: false,
      canCancel: true,
    });
  });

  it('should allow no change of a Capacity Block or a cancelled reservation', () => {
    const block = reservationActions(createReservation({ reservationType: 'capacity-block' }));
    const cancelled = reservationActions(createReservation({ state: 'cancelled' }));
    expect(Object.values(block).some(Boolean)).toBe(false);
    expect(Object.values(cancelled).some(Boolean)).toBe(false);
  });

  it('should leave an interruptible reservation to the one that lends its capacity', () => {
    const lent = createReservation({ sourceCapacityReservationId: 'cr-0b' });
    expect(Object.values(reservationActions(lent)).some(Boolean)).toBe(false);
    expect(reservationTypeLabel(lent)).toBe('Interruptible');
  });

  it('should offer only active reservations with the same settings as a destination', () => {
    const source = createReservation();
    const other = { capacityReservationId: 'cr-0b' };
    expect(canReceiveCapacity(source, source)).toBe(false);
    expect(canReceiveCapacity(source, createReservation(other))).toBe(true);
    expect(
      canReceiveCapacity(source, createReservation({ ...other, instanceType: 't3.small' })),
    ).toBe(false);
    expect(
      canReceiveCapacity(source, createReservation({ ...other, endDateType: 'limited' })),
    ).toBe(false);
  });

  it('should know a commitment only until it ends', () => {
    const reservation = createReservation({
      commitment: { instanceCount: 2, endDate: '2027-01-15T00:00:00Z' },
    });
    expect(isCommitted(reservation, NOW)).toBe(true);
    expect(isCommitted(reservation, Date.parse('2027-01-16T00:00:00Z'))).toBe(false);
    expect(isCommitted(createReservation(), NOW)).toBe(false);
  });

  it('should take a start 5 to 120 days ahead and an end after the commitment', () => {
    const startDate = '2027-01-10T00:00:00Z';
    const future = { startDate, commitmentDays: 14 };
    expect(startDateError('2027-01-03T00:00:00Z', NOW)).toMatch(/5 to 120 days/);
    expect(startDateError(startDate, NOW)).toBeNull();
    expect(startDateError('2027-06-01T00:00:00Z', NOW)).toMatch(/5 to 120 days/);
    expect(endDateError('2026-12-31T00:00:00Z', null, NOW)).toMatch(/in the future/);
    expect(endDateError('2027-01-20T00:00:00Z', future, NOW)).toMatch(/after the commitment/);
    expect(endDateError('2027-01-24T00:00:00Z', future, NOW)).toBeNull();
  });

  it.each([
    ['0', false],
    ['1', true],
    ['14', true],
    ['15', false],
    ['21', true],
    ['182', true],
    ['189', false],
    ['1.5', false],
  ])('should judge a block of %s days', (days, isValid) => {
    expect(blockDurationError(days) === null).toBe(isValid);
  });
});
