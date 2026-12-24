import type { Ec2Tag } from '../shared/ec2-shared-types';

export type ReservedInstancesScope = 'Region' | 'Availability Zone';
export type OfferingClass = 'standard' | 'convertible';

interface ReservedInstancesTerms {
  instanceType: string | null;
  scope: ReservedInstancesScope | null;
  /** Null for the whole Region. */
  availabilityZone: string | null;
  termSeconds: number | null;
  offeringClass: OfferingClass | null;
  /** "All Upfront", "Partial Upfront" or "No Upfront". */
  offeringType: string | null;
  /** The upfront price of one instance. */
  fixedPrice: number;
  /** What an instance costs per hour, whether it runs or not. */
  hourlyPrice: number;
  currencyCode: string | null;
  platform: string | null;
  tenancy: string | null;
}

export interface ReservedInstances extends ReservedInstancesTerms {
  reservedInstancesId: string;
  name: string | null;
  instanceCount: number;
  /** "payment-pending", "active", "retired", "queued" or "queued-deleted". */
  state: string | null;
  start: string | null;
  end: string | null;
  tags: Ec2Tag[];
}

export interface ReservedInstancesOffering extends ReservedInstancesTerms {
  offeringId: string;
}

export interface OfferingSearchInput {
  instanceType: string;
  platform: string;
  scope: ReservedInstancesScope;
  /** Left out for any. */
  offeringClass?: OfferingClass;
  offeringType?: string;
  termSeconds?: number;
  availabilityZone?: string;
}

export interface PurchaseInput {
  offeringId: string;
  instanceCount: number;
  /** ISO time to queue the purchase for; now when left out. */
  purchaseTime?: string;
}

export interface TargetConfiguration {
  scope: ReservedInstancesScope;
  availabilityZone?: string;
  instanceCount: number;
}

export interface ModifyInput {
  reservedInstancesIds: string[];
  targetConfigurations: TargetConfiguration[];
}

export interface ExchangeInput {
  reservedInstancesIds: string[];
  offeringId: string;
}

export interface ReservationWorth {
  hourlyPrice: string | null;
  remainingUpfrontValue: string | null;
  remainingTotalValue: string | null;
}

export interface ExchangeQuote {
  isValidExchange: boolean;
  validationFailureReason: string | null;
  paymentDue: string | null;
  currencyCode: string | null;
  instanceCount: number;
  expiresAt: string | null;
  currentValue: ReservationWorth;
  newValue: ReservationWorth;
}

export interface PriceSchedule {
  /** How many months of the term are left while this price holds. */
  term: number;
  price: number;
}

export interface MarketplaceListing {
  listingId: string;
  reservedInstancesId: string;
  status: string | null;
  createDate: string | null;
  updateDate: string | null;
  availableCount: number;
  soldCount: number;
  cancelledCount: number;
  pendingCount: number;
  priceSchedules: (PriceSchedule & { active: boolean })[];
}

export interface CreateListingInput {
  reservedInstancesId: string;
  instanceCount: number;
  priceSchedules: PriceSchedule[];
}
