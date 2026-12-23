import type {
  MarketplaceListing,
  ReservedInstances,
  ReservedInstancesOffering,
} from './reserved-instances-types';

export const RESERVED_ID = 'ec200000-0000-8000-8000-0000000000a1';
export const LISTING_ID = 'ec200000-0000-8000-8000-0000000000b1';
export const ONE_YEAR_SECONDS = 31_536_000;

export function createReservedInstances(
  overrides: Partial<ReservedInstances> = {},
): ReservedInstances {
  return {
    reservedInstancesId: RESERVED_ID,
    name: null,
    instanceType: 'm3.medium',
    scope: 'Region',
    availabilityZone: null,
    termSeconds: ONE_YEAR_SECONDS,
    offeringClass: 'standard',
    offeringType: 'No Upfront',
    fixedPrice: 0,
    hourlyPrice: 0.042,
    currencyCode: 'USD',
    platform: 'Linux/UNIX',
    tenancy: 'default',
    instanceCount: 3,
    state: 'active',
    start: '2030-01-01T00:00:00.000Z',
    end: '2031-01-01T00:00:00.000Z',
    tags: [],
    ...overrides,
  };
}

export function createOffering(
  overrides: Partial<ReservedInstancesOffering> = {},
): ReservedInstancesOffering {
  return {
    offeringId: 'rio-01',
    instanceType: 'm3.medium',
    scope: 'Region',
    availabilityZone: null,
    termSeconds: ONE_YEAR_SECONDS,
    offeringClass: 'standard',
    offeringType: 'All Upfront',
    fixedPrice: 100,
    hourlyPrice: 0,
    currencyCode: 'USD',
    platform: 'Linux/UNIX',
    tenancy: 'default',
    ...overrides,
  };
}

export function createListing(overrides: Partial<MarketplaceListing> = {}): MarketplaceListing {
  return {
    listingId: LISTING_ID,
    reservedInstancesId: RESERVED_ID,
    status: 'active',
    createDate: '2030-02-01T00:00:00.000Z',
    updateDate: '2030-02-01T00:00:00.000Z',
    availableCount: 2,
    soldCount: 0,
    cancelledCount: 0,
    pendingCount: 0,
    priceSchedules: [{ term: 11, price: 80, active: true }],
    ...overrides,
  };
}
