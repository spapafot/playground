import type { CapacityReservationSummary } from './capacity-reservation-types';

/** The platforms CreateCapacityReservation knows, the most common ones first. */
export const RESERVATION_PLATFORMS = [
  'Linux/UNIX',
  'Red Hat Enterprise Linux',
  'SUSE Linux',
  'Windows',
  'Windows with SQL Server',
  'Windows with SQL Server Enterprise',
  'Windows with SQL Server Standard',
  'Windows with SQL Server Web',
  'Linux with SQL Server Standard',
  'Linux with SQL Server Web',
  'Linux with SQL Server Enterprise',
  'RHEL with SQL Server Standard',
  'RHEL with SQL Server Enterprise',
  'RHEL with SQL Server Web',
  'RHEL with HA',
  'RHEL with HA and SQL Server Standard',
  'RHEL with HA and SQL Server Enterprise',
  'Ubuntu Pro',
] as const;

export const DEFAULT_PLATFORM = RESERVATION_PLATFORMS[0];
export const MAX_RESERVED_INSTANCES = 1000;
/** The most instances that one change adds or takes away. */
export const MAX_CAPACITY_CHANGE = 1000;
export const CAPACITY_BLOCK_TYPE = 'capacity-block';

/** EC2's limits for one Capacity Block. */
export const MAX_BLOCK_INSTANCES = 64;
const MAX_BLOCK_DAYS_BY_DAY = 14;
const MAX_BLOCK_DAYS = 182;
const DAYS_PER_WEEK = 7;

const DAY_MS = 86_400_000;
/** EC2's limits for a future-dated reservation. */
export const MIN_START_DAYS = 5;
export const MAX_START_DAYS = 120;
export const MIN_COMMITMENT_DAYS = 14;

const ALLOCATION_ACTIVE = 'active';
const CHANGING_STATES = new Set(['pending', 'assessing', 'payment-pending', 'cancelling']);
const CANCELLABLE_STATES = new Set(['active', 'assessing', 'scheduled', 'delayed']);

const ELIGIBILITY_LABELS: Readonly<Record<string, string>> = {
  open: 'Open',
  targeted: 'Targeted',
};

/** EC2's CapacityReservationPreference, as the instance and template pages name it. */
const PREFERENCE_LABELS: Readonly<Record<string, string>> = {
  open: 'Open',
  none: 'None',
  'capacity-reservations-only': 'Capacity Reservations only',
};
/** The accelerated families that AWS sells Capacity Blocks for. */
const BLOCK_INSTANCE_TYPE = /^(?:p4de?|p5(?:e|en)?|p6-[a-z0-9]+|trn\d[a-z]*)\./;

export function hasCapacityBlocks(instanceType: string): boolean {
  return BLOCK_INSTANCE_TYPE.test(instanceType);
}

export function preferenceLabel(preference: string | null): string {
  return PREFERENCE_LABELS[preference ?? ''] ?? '-';
}

export function eligibilityLabel(criteria: string | null): string {
  return ELIGIBILITY_LABELS[criteria ?? ''] ?? '-';
}

export function isReservationChanging({
  state,
  interruptibleAllocation,
}: CapacityReservationSummary): boolean {
  return (
    CHANGING_STATES.has(state ?? '') ||
    (interruptibleAllocation !== null && interruptibleAllocation.status !== ALLOCATION_ACTIVE)
  );
}

export function isCapacityBlock({ reservationType }: CapacityReservationSummary): boolean {
  return reservationType === CAPACITY_BLOCK_TYPE;
}

export function isInterruptible(reservation: CapacityReservationSummary): boolean {
  return reservation.sourceCapacityReservationId !== null;
}

/** "On-Demand", "Capacity Block" or "Interruptible", as the lists and details name it. */
export function reservationTypeLabel(reservation: CapacityReservationSummary): string {
  if (isCapacityBlock(reservation)) return 'Capacity Block';
  return isInterruptible(reservation) ? 'Interruptible' : 'On-Demand';
}

export function usedInstanceCount(reservation: CapacityReservationSummary): number {
  return reservation.totalInstanceCount - reservation.availableInstanceCount;
}

/** Inside its commitment a reservation keeps its size and is cancelled only against charges. */
export function isCommitted(
  { commitment }: CapacityReservationSummary,
  now: number = Date.now(),
): boolean {
  return Boolean(commitment?.endDate && Date.parse(commitment.endDate) > now);
}

/**
 * What the state of a reservation allows. A Capacity Block can be neither changed nor cancelled,
 * and an interruptible reservation is controlled by the one that lends its capacity.
 */
export function reservationActions(reservation: CapacityReservationSummary): {
  canModify: boolean;
  canSplit: boolean;
  canMove: boolean;
  canLend: boolean;
  canCancel: boolean;
} {
  const isOwn = !isCapacityBlock(reservation) && !isInterruptible(reservation);
  const isActive = reservation.state === 'active' && isOwn;
  const { interruptibleAllocation, availableInstanceCount } = reservation;
  return {
    canModify: isActive,
    // The source keeps at least one instance
    canSplit: isActive && availableInstanceCount > 1,
    canMove: isActive && availableInstanceCount > 0,
    canLend: isActive && (interruptibleAllocation !== null || availableInstanceCount > 0),
    canCancel: CANCELLABLE_STATES.has(reservation.state ?? '') && isOwn,
  };
}

/** What an instance needs from its reservation; null is not known and not compared. */
export interface ReservationNeeds {
  /** The kind of reservation the purchasing option runs in. */
  kind: 'on-demand' | 'capacity-block' | 'interruptible';
  instanceType: string | null;
  platform: string | null;
  availabilityZone: string | null;
  tenancy: string | null;
}

function reservationKind(reservation: CapacityReservationSummary): ReservationNeeds['kind'] {
  if (isCapacityBlock(reservation)) return 'capacity-block';
  return isInterruptible(reservation) ? 'interruptible' : 'on-demand';
}

/** Whether an instance can run in the reservation; EC2 only answers "not enough capacity". */
export function canHoldInstance(
  reservation: CapacityReservationSummary,
  needs: ReservationNeeds,
): boolean {
  const matches = (needed: string | null, reserved: string | null) =>
    needed === null || needed === reserved;
  return (
    reservation.state === 'active' &&
    reservation.availableInstanceCount > 0 &&
    reservationKind(reservation) === needs.kind &&
    matches(needs.instanceType, reservation.instanceType) &&
    matches(needs.platform, reservation.platform) &&
    matches(needs.availabilityZone, reservation.availabilityZone) &&
    matches(needs.tenancy, reservation.tenancy)
  );
}

/** EC2 moves capacity only between active reservations that share all of these. */
export function canReceiveCapacity(
  source: CapacityReservationSummary,
  destination: CapacityReservationSummary,
): boolean {
  return (
    destination.capacityReservationId !== source.capacityReservationId &&
    destination.state === 'active' &&
    !isCapacityBlock(destination) &&
    !isInterruptible(destination) &&
    destination.instanceType === source.instanceType &&
    destination.platform === source.platform &&
    destination.availabilityZone === source.availabilityZone &&
    destination.tenancy === source.tenancy &&
    destination.endDateType === source.endDateType
  );
}

export function startDateError(startDate: string, now: number = Date.now()): string | null {
  const daysAhead = (Date.parse(startDate) - now) / DAY_MS;
  return daysAhead >= MIN_START_DAYS && daysAhead <= MAX_START_DAYS
    ? null
    : `The start must be ${MIN_START_DAYS} to ${MAX_START_DAYS} days from now.`;
}

/** The end must lie in the future, and after the commitment of a future-dated reservation. */
export function endDateError(
  endDate: string,
  future: { startDate: string; commitmentDays: number } | null,
  now: number = Date.now(),
): string | null {
  const end = Date.parse(endDate);
  if (end <= now) return 'The end date must be in the future.';
  if (future && end < Date.parse(future.startDate) + future.commitmentDays * DAY_MS) {
    return 'The end date must be after the commitment duration.';
  }
  return null;
}

/** 1 to 14 days, then whole weeks up to 182 days. */
export function blockDurationError(text: string): string | null {
  const days = Number(text);
  const isValid =
    /^\d+$/.test(text.trim()) &&
    days >= 1 &&
    days <= MAX_BLOCK_DAYS &&
    (days <= MAX_BLOCK_DAYS_BY_DAY || days % DAYS_PER_WEEK === 0);
  return isValid ? null : 'Enter 1 to 14 days, or a multiple of 7 up to 182.';
}
