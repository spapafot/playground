import type { ServedEngine, Tag } from '../rds-types';

/** The terms that an offering and a reservation bought from it share. */
interface ReservedTerms {
  /** The engine and license, for example "postgresql" or "oracle-se2(li)". */
  productDescription: string;
  instanceClass: string;
  multiAZ: boolean;
  durationSeconds: number;
  /** "No Upfront", "Partial Upfront" or "All Upfront". */
  offeringType: string;
  /** Per DB instance for an offering, for the whole purchase for a reservation. */
  fixedPrice: number;
  hourlyPrice: number;
  currencyCode: string | null;
}

export interface ReservedOffering extends ReservedTerms {
  offeringId: string;
}

export interface ReservedInstance extends ReservedTerms {
  reservedInstanceId: string;
  arn: string | null;
  offeringId: string | null;
  leaseId: string | null;
  /** payment-pending, active, payment-failed or retired. */
  state: string;
  instanceCount: number;
  startTime: string | null;
}

export interface PurchaseReservedInstanceInput {
  offeringId: string;
  /** RDS generates one without it. */
  reservedInstanceId?: string;
  instanceCount: number;
  tags: Tag[];
}

export interface ZoneCapacity {
  availabilityZone: string;
  availableCapacity: number;
}

export interface CapacityReservation {
  id: string;
  name: string;
  arn: string | null;
  /** active, pending, scheduled, assessing, delayed, cancelled, expired or failed. */
  state: string;
  engine: string;
  instanceClass: string;
  licenseModel: string | null;
  /** The reserved DB instances in each Availability Zone. */
  capacityPerZone: number;
  zones: ZoneCapacity[];
  createdTime: string | null;
  startDate: string | null;
  /** null: the reservation stays until it is cancelled. */
  endDate: string | null;
  commitmentEndDate: string | null;
  tags: Tag[];
}

export interface CreateCapacityReservationInput {
  name: string;
  engine: ServedEngine;
  instanceClass: string;
  capacityPerZone: number;
  availabilityZones: string[];
  endDate?: string;
  tags: Tag[];
}

/** Only what changes; an endDate of null takes the end date away. */
export interface ModifyCapacityReservationInput {
  capacityPerZone?: number;
  endDate?: string | null;
}
