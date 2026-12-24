import type {
  MarketplaceListing,
  ReservedInstances,
  ReservedInstancesOffering,
  TargetConfiguration,
} from './reserved-instances-types';

const ONE_YEAR_SECONDS = 31_536_000;
const YEARS_IN_LONG_TERM = 3;
const SECONDS_PER_HOUR = 3600;
const MONTHS_PER_YEAR = 12;
const MS_PER_MONTH = (ONE_YEAR_SECONDS * 1000) / MONTHS_PER_YEAR;
const MAX_QUEUE_YEARS = 3;
const MAX_PRICE_DIGITS = 4;
const CENTS_PER_DOLLAR = 100;
const DEFAULT_CURRENCY = 'USD';
const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/;

export const MAX_INSTANCES = 1000;

export const RESERVED_PLATFORMS = [
  'Linux/UNIX',
  'Linux/UNIX (Amazon VPC)',
  'Windows',
  'Windows (Amazon VPC)',
] as const;
export const PAYMENT_OPTIONS = ['All Upfront', 'Partial Upfront', 'No Upfront'] as const;
export const TERMS = [
  { seconds: ONE_YEAR_SECONDS, label: '1 year' },
  { seconds: ONE_YEAR_SECONDS * YEARS_IN_LONG_TERM, label: '3 years' },
] as const;

export function termLabel(seconds: number | null): string {
  if (seconds === null) return '-';
  const known = TERMS.find((term) => term.seconds === seconds);
  if (known) return known.label;
  const months = Math.round((seconds * 1000) / MS_PER_MONTH);
  return `${months} ${months === 1 ? 'month' : 'months'}`;
}

export function formatPrice(amount: number, currency: string | null): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency ?? DEFAULT_CURRENCY,
    maximumFractionDigits: MAX_PRICE_DIGITS,
  }).format(amount);
}

/** An amount the API writes as text, or null. */
export function formatPriceText(amount: string | null, currency: string | null): string {
  return amount === null || amount === '' ? '-' : formatPrice(Number(amount), currency);
}

/** The upfront price spread over the term, plus the hourly price. */
export function effectiveRate(offering: ReservedInstancesOffering): number {
  const hours = (offering.termSeconds ?? 0) / SECONDS_PER_HOUR;
  return offering.hourlyPrice + (hours > 0 ? offering.fixedPrice / hours : 0);
}

export function describeOffering(offering: ReservedInstancesOffering): string {
  return [
    offering.instanceType,
    termLabel(offering.termSeconds),
    offering.offeringType,
    offering.offeringClass,
    offering.availabilityZone,
  ]
    .filter(Boolean)
    .join(', ');
}

/** The payment settles by itself within seconds. */
export function isSettling(reserved: ReservedInstances): boolean {
  return reserved.state === 'payment-pending';
}

function isActive(reserved: ReservedInstances): boolean {
  return reserved.state === 'active';
}

function termsKey(reserved: ReservedInstances): string {
  return [
    reserved.instanceType,
    reserved.termSeconds,
    reserved.offeringClass,
    reserved.offeringType,
    reserved.platform,
    reserved.tenancy,
    reserved.end,
  ].join('|');
}

/** Why the selected Reserved Instances cannot be changed together, or null when they can. */
export function modifyBlocker(
  selected: readonly ReservedInstances[],
  listings: readonly MarketplaceListing[],
): string | null {
  if (!selected.every(isActive)) return 'Only active Reserved Instances can be modified.';
  // A modification replaces the purchase, and the listing would stay with the retired one
  if (selected.some((item) => activeListingOf(item, listings))) {
    return 'Reserved Instances with an active listing cannot be modified. Cancel the listing first.';
  }
  if (new Set(selected.map(termsKey)).size > 1) {
    return 'Only Reserved Instances with the same type, terms and end date can be modified together.';
  }
  return null;
}

export function exchangeBlocker(selected: readonly ReservedInstances[]): string | null {
  return selected.every((item) => isActive(item) && item.offeringClass === 'convertible')
    ? null
    : 'Only active Convertible Reserved Instances can be exchanged.';
}

export function activeListingOf(
  reserved: ReservedInstances,
  listings: readonly MarketplaceListing[],
): MarketplaceListing | undefined {
  return listings.find(
    (listing) =>
      listing.reservedInstancesId === reserved.reservedInstancesId && listing.status === 'active',
  );
}

export function sellBlocker(
  reserved: ReservedInstances,
  listings: readonly MarketplaceListing[],
): string | null {
  if (!isActive(reserved) || reserved.offeringClass !== 'standard') {
    return 'Only active Standard Reserved Instances can be sold.';
  }
  return activeListingOf(reserved, listings)
    ? 'These Reserved Instances are already listed.'
    : null;
}

export function renewBlocker(reserved: ReservedInstances): string | null {
  return isActive(reserved) && reserved.scope === 'Region'
    ? null
    : 'Only active Reserved Instances with the Region scope can be renewed.';
}

export function deleteQueuedBlocker(selected: readonly ReservedInstances[]): string | null {
  return selected.every((item) => item.state === 'queued')
    ? null
    : 'Only queued purchases can be deleted.';
}

/** The day a purchase is queued for starts at midnight UTC. */
export function toPurchaseTime(date: string): string {
  return `${date}T00:00:00Z`;
}

/** EC2 queues purchases for a later day, at most three years ahead. */
export function orderDateError(date: string, now: Date = new Date()): string | null {
  if (date === '') return null;
  const time = Date.parse(toPurchaseTime(date));
  if (Number.isNaN(time)) return 'Enter a date as YYYY/MM/DD.';
  const latest = new Date(now);
  latest.setUTCFullYear(latest.getUTCFullYear() + MAX_QUEUE_YEARS);
  if (time <= now.getTime()) return 'Choose a date after today.';
  return time > latest.getTime() ? 'Choose a date within the next three years.' : null;
}

/** Whether the targets are what the Reserved Instances already have, in any order. */
export function isUnchanged(
  selected: readonly ReservedInstances[],
  targets: readonly TargetConfiguration[],
): boolean {
  const keysOf = (items: readonly { zone: string | null | undefined; count: number }[]) =>
    items
      .map((item) => `${item.zone ?? ''}|${item.count}`)
      .sort()
      .join();
  return (
    keysOf(selected.map((item) => ({ zone: item.availabilityZone, count: item.instanceCount }))) ===
    keysOf(targets.map((item) => ({ zone: item.availabilityZone, count: item.instanceCount })))
  );
}

/** Months left in the term. A part month counts as one, as in EC2's price schedules. */
export function monthsRemaining(reserved: ReservedInstances, now: number = Date.now()): number {
  if (!reserved.end) return 1;
  return Math.max(1, Math.ceil((Date.parse(reserved.end) - now) / MS_PER_MONTH));
}

/** The default price of a listing falls by the same amount every month. */
export function linearPrice(firstPrice: string, months: number, monthsLeft: number): string {
  if (!PRICE_PATTERN.test(firstPrice)) return '';
  const cents = Math.round(((Number(firstPrice) * monthsLeft) / months) * CENTS_PER_DOLLAR);
  return (cents / CENTS_PER_DOLLAR).toFixed(2);
}

export function priceError(price: string): string | null {
  return PRICE_PATTERN.test(price.trim())
    ? null
    : 'Enter an amount in USD, with at most two decimals.';
}
