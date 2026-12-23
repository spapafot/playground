import type {
  CapacityBlockOffering,
  CapacityReservationSummary,
} from './capacity-reservation-types';

export const RESERVATION_ID = 'cr-0000000000000000a';

export function createReservation(
  overrides: Partial<CapacityReservationSummary> = {},
): CapacityReservationSummary {
  return {
    capacityReservationId: RESERVATION_ID,
    name: 'web',
    arn: `arn:aws:ec2:us-east-1:000000000000:capacity-reservation/${RESERVATION_ID}`,
    instanceType: 't3.micro',
    platform: 'Linux/UNIX',
    availabilityZone: 'us-east-1a',
    availabilityZoneId: 'use1-az1',
    tenancy: 'default',
    totalInstanceCount: 4,
    availableInstanceCount: 4,
    state: 'active',
    instanceMatchCriteria: 'targeted',
    startDate: '2026-12-01T10:00:00.000Z',
    endDateType: 'unlimited',
    endDate: null,
    createDate: '2026-12-01T10:00:00.000Z',
    reservationType: 'default',
    capacityBlockId: null,
    fleetId: null,
    ownerId: '000000000000',
    commitment: null,
    interruptibleAllocation: null,
    sourceCapacityReservationId: null,
    tags: [{ key: 'Name', value: 'web' }],
    ...overrides,
  };
}

export function createOffering(
  overrides: Partial<CapacityBlockOffering> = {},
): CapacityBlockOffering {
  return {
    offeringId: 'cbo-1',
    instanceType: 'p5.48xlarge',
    availabilityZone: 'us-east-1a',
    instanceCount: 1,
    durationHours: 48,
    startDate: '2027-01-10T12:00:00.000Z',
    endDate: '2027-01-12T12:00:00.000Z',
    upfrontFee: '480.00',
    currencyCode: 'USD',
    ...overrides,
  };
}
