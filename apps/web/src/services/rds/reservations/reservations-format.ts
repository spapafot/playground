import type { RadioGroupProps } from '@cloudscape-design/components/radio-group';

import { EMPTY_VALUE } from '../../../config';
import { parseWholeNumber } from '../../../utils/duration';
import type { CapacityReservation, ReservedInstance, ReservedOffering } from './reservations-types';

const SECONDS_PER_DAY = 86_400;
const SECONDS_PER_YEAR = 365 * SECONDS_PER_DAY;
const MS_PER_SECOND = 1000;
const DEFAULT_CURRENCY = 'USD';
const MAX_PRICE_DIGITS = 5;
const MAX_IDENTIFIER_LENGTH = 63;

const RESERVED_INSTANCE_ID = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;
const CAPACITY_NAME = /^[a-z](?:-?[a-z0-9])*$/;
const CAPACITY_ID_PREFIX = 'dbcr-';

/** States that a reservation leaves by itself within seconds. */
const SETTLING_STATES = new Set(['payment-pending', 'pending', 'assessing']);
/** A capacity reservation in one of these stays listed. */
const ENDED_STATES = new Set(['cancelled', 'expired', 'failed']);

export const NO_BILLING_TEXT = 'The emulator bills nothing.';

export type EndChoice = 'unlimited' | 'limited';

export const END_ITEMS: RadioGroupProps.RadioButtonDefinition[] = [
  { value: 'unlimited', label: 'Manually', description: 'Until you cancel it.' },
  { value: 'limited', label: 'Specific time' },
];

export function isSettlingReservation(state: string): boolean {
  return SETTLING_STATES.has(state);
}

/** RDS modifies and cancels only an active reservation. */
export function canChange(reservation: Pick<CapacityReservation, 'state'>): boolean {
  return reservation.state === 'active';
}

export function hasEnded(reservation: Pick<CapacityReservation, 'state'>): boolean {
  return ENDED_STATES.has(reservation.state);
}

/** "1 year" or "3 years"; days for a term that is not whole years. */
export function formatTerm(durationSeconds: number): string {
  const isYears = durationSeconds % SECONDS_PER_YEAR === 0;
  const amount = durationSeconds / (isYears ? SECONDS_PER_YEAR : SECONDS_PER_DAY);
  const unit = isYears ? 'year' : 'day';
  return `${Math.ceil(amount)} ${unit}${amount === 1 ? '' : 's'}`;
}

/** "$0.00594"; hourly prices need more than two digits. */
export function formatPrice(amount: number, currencyCode: string | null): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currencyCode ?? DEFAULT_CURRENCY,
    maximumFractionDigits: MAX_PRICE_DIGITS,
  }).format(amount);
}

/** Whole days until the term ends, never below 0; null without a start. */
export function remainingDays(
  { startTime, durationSeconds }: Pick<ReservedInstance, 'startTime' | 'durationSeconds'>,
  now: Date,
): number | null {
  if (!startTime) return null;
  const endMs = Date.parse(startTime) + durationSeconds * MS_PER_SECOND;
  return Math.max(0, Math.ceil((endMs - now.getTime()) / (SECONDS_PER_DAY * MS_PER_SECOND)));
}

export function formatRemainingDays(reservation: ReservedInstance, now: Date): string {
  const days = remainingDays(reservation, now);
  return days === null ? EMPTY_VALUE : String(days);
}

export interface OfferingChoice {
  instanceClass: string | null;
  multiAZ: boolean;
  durationSeconds: number;
  offeringType: string;
}

/** The one offering with these terms, if RDS sells it. */
export function findOffering(
  offerings: readonly ReservedOffering[],
  choice: OfferingChoice,
): ReservedOffering | undefined {
  return offerings.find(
    (offering) =>
      offering.instanceClass === choice.instanceClass &&
      offering.multiAZ === choice.multiAZ &&
      offering.durationSeconds === choice.durationSeconds &&
      offering.offeringType === choice.offeringType,
  );
}

/** For a number of DB instances. The quota depends on the account, so RDS checks the maximum. */
export function countError(text: string): string | null {
  const count = parseWholeNumber(text);
  return count === null || count < 1 ? 'Enter a whole number of 1 or more.' : null;
}

export const RESERVED_ID_CONSTRAINT =
  'Up to 63 letters, digits or hyphens. Starts with a letter, does not end with a hyphen and has no two hyphens in a row.';

/** An empty ID is fine: RDS generates one. */
export function reservedInstanceIdError(id: string): string | null {
  if (id === '') return null;
  return id.length <= MAX_IDENTIFIER_LENGTH && RESERVED_INSTANCE_ID.test(id)
    ? null
    : RESERVED_ID_CONSTRAINT;
}

export const CAPACITY_NAME_CONSTRAINT =
  'Up to 63 lowercase letters, digits or hyphens. Starts with a letter, does not end with a hyphen and has no two hyphens in a row.';

export function capacityNameError(name: string): string | null {
  if (name === '') return 'Enter a name.';
  if (name.startsWith(CAPACITY_ID_PREFIX)) {
    return `The name cannot start with "${CAPACITY_ID_PREFIX}".`;
  }
  return name.length <= MAX_IDENTIFIER_LENGTH && CAPACITY_NAME.test(name)
    ? null
    : CAPACITY_NAME_CONSTRAINT;
}

/** The end of a capacity reservation; null for a date in the future. */
export function endDateError(endDate: string | null, now: Date): string | null {
  if (endDate === null) return 'Enter a date and a time.';
  return Date.parse(endDate) > now.getTime() ? null : 'The end date must be in the future.';
}
