import type { Ec2Tag } from '../shared/ec2-shared-types';

export type InstanceMatchCriteria = 'open' | 'targeted';

/** Capacity lent to a second, interruptible reservation until the owner takes it back. */
export interface InterruptibleAllocation {
  capacityReservationId: string | null;
  instanceCount: number;
  targetInstanceCount: number;
  status: string | null;
}

export interface CapacityReservationSummary {
  capacityReservationId: string;
  name: string | null;
  arn: string | null;
  instanceType: string | null;
  platform: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  tenancy: string | null;
  totalInstanceCount: number;
  availableInstanceCount: number;
  state: string | null;
  instanceMatchCriteria: string | null;
  startDate: string | null;
  endDateType: string | null;
  endDate: string | null;
  createDate: string | null;
  /** "default" or "capacity-block". */
  reservationType: string | null;
  capacityBlockId: string | null;
  fleetId: string | null;
  ownerId: string | null;
  /** Future-dated reservations only. */
  commitment: { instanceCount: number | null; endDate: string | null } | null;
  interruptibleAllocation: InterruptibleAllocation | null;
  /** Set for an interruptible reservation: the one that lends the capacity. */
  sourceCapacityReservationId: string | null;
  tags: Ec2Tag[];
}

export interface ReservationInstance {
  instanceId: string;
  name: string | null;
  state: string | null;
  launchTime: string | null;
}

export interface CapacityReservationDetail extends CapacityReservationSummary {
  instances: ReservationInstance[];
}

export interface CreateCapacityReservationInput {
  instanceType: string;
  platform: string;
  availabilityZone: string;
  tenancy: string;
  instanceCount: number;
  instanceMatchCriteria: InstanceMatchCriteria;
  startDate?: string;
  commitmentDays?: number;
  endDate?: string;
  tags: Ec2Tag[];
}

export interface ModifyCapacityReservationInput {
  instanceCount?: number;
  /** null removes the end date. */
  endDate?: string | null;
  instanceMatchCriteria?: InstanceMatchCriteria;
}

export interface CancellationQuote {
  quoteId: string;
  expirationTime: string | null;
  committedInstanceCount: number | null;
  chargeHours: number | null;
  chargeEndDate: string | null;
}

export interface CapacityBlockSearch {
  instanceType: string;
  instanceCount: number;
  durationHours: number;
  earliestStartDate?: string;
  latestEndDate?: string;
}

export interface CapacityBlockOffering {
  offeringId: string;
  instanceType: string | null;
  availabilityZone: string | null;
  instanceCount: number;
  durationHours: number;
  startDate: string | null;
  endDate: string | null;
  upfrontFee: string | null;
  currencyCode: string | null;
}

export interface PurchaseCapacityBlockInput {
  offeringId: string;
  platform: string;
  tags: Ec2Tag[];
}
