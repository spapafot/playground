import type { CapacityReservation, ReservedInstance, ReservedOffering } from './reservations-types';

export const ONE_YEAR = 31_536_000;
export const THREE_YEARS = 94_608_000;
export const OFFERING_ID = '5bd7a896-52cb-4227-8d8d-e7f9a6e8030f';
export const CAPACITY_ID = 'dbcr-764cd49dda9aec368cc87490';

export function createOffering(overrides: Partial<ReservedOffering> = {}): ReservedOffering {
  return {
    offeringId: OFFERING_ID,
    productDescription: 'postgresql',
    instanceClass: 'db.t3.micro',
    multiAZ: false,
    durationSeconds: ONE_YEAR,
    offeringType: 'No Upfront',
    fixedPrice: 0,
    hourlyPrice: 0.01238,
    currencyCode: 'USD',
    ...overrides,
  };
}

export function createReservedInstance(
  overrides: Partial<ReservedInstance> = {},
): ReservedInstance {
  return {
    reservedInstanceId: 'orders-reserved',
    arn: 'arn:aws:rds:us-east-1:000000000000:ri:orders-reserved',
    offeringId: OFFERING_ID,
    leaseId: 'lease-1',
    state: 'active',
    instanceCount: 2,
    startTime: '2026-12-01T00:00:00.000Z',
    productDescription: 'postgresql',
    instanceClass: 'db.t3.micro',
    multiAZ: false,
    durationSeconds: ONE_YEAR,
    offeringType: 'All Upfront',
    fixedPrice: 199.48,
    hourlyPrice: 0,
    currencyCode: 'USD',
    ...overrides,
  };
}

export function createCapacityReservation(
  overrides: Partial<CapacityReservation> = {},
): CapacityReservation {
  return {
    id: CAPACITY_ID,
    name: 'orders-capacity',
    arn: `arn:aws:rds:us-east-1:000000000000:db-capacity-reservation:${CAPACITY_ID}`,
    state: 'active',
    engine: 'postgres',
    instanceClass: 'db.m5.large',
    licenseModel: null,
    capacityPerZone: 2,
    zones: [
      { availabilityZone: 'us-east-1a', availableCapacity: 2 },
      { availabilityZone: 'us-east-1b', availableCapacity: 1 },
    ],
    createdTime: '2026-12-01T00:00:00.000Z',
    startDate: null,
    endDate: null,
    commitmentEndDate: null,
    tags: [{ key: 'team', value: 'orders' }],
    ...overrides,
  };
}
