import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../config';
import type { CertificateSummary, LightsailLocation, LightsailTag } from './lightsail-types';

const MB_PER_GB = 1024;
const GB_PER_TB = 1024;
const MORNING_END_HOUR = 12;
const AFTERNOON_END_HOUR = 18;

const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** The home-style pages' h1: "Good morning" / "Good afternoon" ("Good evening" is Playground's). */
export function greeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < MORNING_END_HOUR) return 'Good morning';
  if (hour < AFTERNOON_END_HOUR) return 'Good afternoon';
  return 'Good evening';
}

/** A catalog price as the console writes it: "$5", "$1,324", "$9.50", "$2.50". */
export function formatPrice(price: number): string {
  const fractionDigits = Number.isInteger(price) ? 0 : 2;
  return `$${price.toLocaleString('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })}`;
}

/** Every domain that a certificate is valid for, its own first. */
export function certificateDomainNames({
  domainName,
  subjectAlternativeNames,
}: Pick<CertificateSummary, 'domainName' | 'subjectAlternativeNames'>): string[] {
  return [...new Set([...(domainName ? [domainName] : []), ...subjectAlternativeNames])];
}

/** Memory as the plan tiles show it: "512 MB", "1 GB", "16 GB". */
export function formatMemory(gigabytes: number): string {
  return gigabytes < 1
    ? `${numberFormatter.format(gigabytes * MB_PER_GB)} MB`
    : `${numberFormatter.format(gigabytes)} GB`;
}

/** Storage in GB with thousands separators: "1,280 GB". */
export function formatStorage(gigabytes: number): string {
  return `${numberFormatter.format(gigabytes)} GB`;
}

/** Monthly transfer: whole terabytes from 1 TB ("2 TB"), gigabytes below ("100 GB"). */
export function formatTransfer(gigabytes: number): string {
  return gigabytes >= GB_PER_TB
    ? `${numberFormatter.format(gigabytes / GB_PER_TB)} TB`
    : `${numberFormatter.format(gigabytes)} GB`;
}

/** "1 vCPU", "2 vCPUs", "0.25 vCPUs". */
export function formatVcpus(count: number): string {
  return `${numberFormatter.format(count)} ${count === 1 ? 'vCPU' : 'vCPUs'}`;
}

/** The zone letter the console uses: us-east-1a -> "A". */
export function zoneLetter(availabilityZone: string): string {
  return availabilityZone.slice(-1).toUpperCase();
}

/**
 * The location block's place: "Virginia, Zone A (us-east-1a)" for a zone, "Virginia, all zones
 * (us-east-1)" for a Region-wide resource.
 */
export function formatPlace(regionDisplayName: string, regionName: string, zone?: string): string {
  return zone
    ? `${regionDisplayName}, Zone ${zoneLetter(zone)} (${zone})`
    : `${regionDisplayName}, all zones (${regionName})`;
}

/** A resource's location in lists and details: "Virginia, Zone A (us-east-1a)" or the Region. */
export function formatLocation(location: LightsailLocation, regionDisplayName: string): string {
  return location.availabilityZone && location.availabilityZone !== 'all'
    ? formatPlace(regionDisplayName, location.regionName, location.availabilityZone)
    : `${regionDisplayName} (${location.regionName})`;
}

/**
 * Lightsail states are lower-case ("running", "in-use"), upper-case ("RUNNING",
 * "PENDING_VALIDATION") or capitalised ("Deployed", "InProgress"); the console shows them in
 * sentence case: "Running", "In-use", "Pending validation", "In progress".
 */
export function formatState(state: string | null | undefined): string {
  if (!state) return EMPTY_VALUE;
  const words = state
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const SUCCESS_STATES = new Set([
  // Certificate domain validation records
  'success',
  'running',
  'available',
  'active',
  'in-use',
  'ready',
  'issued',
  'deployed',
  'succeeded',
  'ok',
  'completed',
  'valid',
  'attached',
]);
const IN_PROGRESS_STATES = new Set([
  'pending',
  'stopping',
  'starting',
  'rebooting',
  'creating',
  'deleting',
  'deploying',
  'updating',
  'provisioning',
  'in progress',
  'inprogress',
  'started',
  'pending validation',
  'pending verification',
  'modifying',
  'backing-up',
  'shutting-down',
  // A container service deployment between DEPLOYING and ACTIVE
  'activating',
  'attaching',
  'detaching',
  'transferring',
]);
const STOPPED_STATES = new Set([
  'stopped',
  'disabled',
  'inactive',
  'detached',
  'unattached',
  'never synced',
]);
const ERROR_STATES = new Set([
  'error',
  'failed',
  'create failed',
  'failed validation',
  'revoked',
  'expired',
]);

/** The status icon for a state, matched case-insensitively. */
export function stateIndicatorType(state: string | null | undefined): StatusIndicatorProps.Type {
  const key = (state ?? '').replace(/_/g, ' ').toLowerCase();
  if (SUCCESS_STATES.has(key)) return 'success';
  if (IN_PROGRESS_STATES.has(key)) return 'in-progress';
  if (STOPPED_STATES.has(key)) return 'stopped';
  if (ERROR_STATES.has(key)) return 'error';
  return 'info';
}

/** "key: value" or just "key" for a key-only tag, as the resource cards list them. */
export function formatTag(tag: LightsailTag): string {
  return tag.value ? `${tag.key}: ${tag.value}` : tag.key;
}

/**
 * The home-style filter "Filter by name, location, tag, or type": a case-insensitive match on
 * any of the resource's searchable texts.
 */
export function matchesFilter(
  filterText: string,
  searchableTexts: readonly (string | null)[],
): boolean {
  const needle = filterText.trim().toLowerCase();
  if (!needle) return true;
  return searchableTexts.some((text) => text?.toLowerCase().includes(needle));
}
