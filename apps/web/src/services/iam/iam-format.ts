import { EMPTY_VALUE } from '../../config';
import type { AttachedPolicyType, EntityType, PolicySummary } from './iam-types';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86_400;
const DAYS_PER_MONTH = 30;
const DAYS_PER_YEAR = 365;
const MILLISECONDS_PER_SECOND = 1000;
const MINUTES_PER_HOUR = 60;
const SERVICE_LINKED_ROLE_POLICY_PATH = '/aws-service-role/';
const POLICY_INDENT = 4;
const DECIMAL_FACTOR = 10;
/** Managed policies may hold up to this many characters, not counting whitespace. */
export const MAX_POLICY_CHARACTERS = 6144;

export const ALL_TYPES_OPTION = { value: 'all', label: 'All types' } as const;

/** "Filter by Type" options, in the console's order. */
export const POLICY_TYPE_OPTIONS: { value: string; label: string }[] = [
  ALL_TYPES_OPTION,
  { value: 'AWS managed', label: 'AWS managed' },
  { value: 'AWS managed - job function', label: 'AWS managed - job function' },
  { value: 'Customer managed', label: 'Customer managed' },
];

/** The Permissions tabs of roles, users and groups also list inline policies. */
export const ATTACHED_POLICY_TYPE_OPTIONS: { value: string; label: string }[] = [
  ...POLICY_TYPE_OPTIONS,
  { value: 'Customer inline', label: 'Customer inline' },
];

const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  Role: 'Roles',
  User: 'IAM Users',
  Group: 'IAM user groups',
};

const monthDayFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: '2-digit',
});

const relativeTimeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'always' });

function parseDate(isoDate: string | null | undefined): Date | null {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? null : date;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

function formatOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absoluteMinutes / MINUTES_PER_HOUR);
  return `${sign}${padTwoDigits(hours)}:${padTwoDigits(absoluteMinutes % MINUTES_PER_HOUR)}`;
}

/** The IAM detail date: "August 08, 2026, 16:53 (UTC+03:00)". */
export function formatIamDate(isoDate: string | null | undefined): string {
  const date = parseDate(isoDate);
  if (!date) return EMPTY_VALUE;
  const time = `${padTwoDigits(date.getHours())}:${padTwoDigits(date.getMinutes())}`;
  return `${monthDayFormatter.format(date)}, ${time} (UTC${formatOffset(date)})`;
}

/**
 * The IAM list date: "3 months ago", "96 days ago", "2 years ago". A date still to come, such
 * as an API key's expiry, reads "in 20 days".
 */
export function formatTimeAgo(isoDate: string | null | undefined, now = Date.now()): string {
  const date = parseDate(isoDate);
  if (!date) return EMPTY_VALUE;
  const offsetSeconds = Math.round((date.getTime() - now) / MILLISECONDS_PER_SECOND);
  // Now and the past count backwards ("0 seconds ago"); only a later date reads "in ..."
  const direction = offsetSeconds > 0 ? 1 : -1;
  const seconds = Math.abs(offsetSeconds);
  const days = Math.floor(seconds / SECONDS_PER_DAY);
  const format = (value: number, unit: Intl.RelativeTimeFormatUnit) =>
    relativeTimeFormatter.format(direction * value, unit);
  if (seconds < SECONDS_PER_MINUTE) return format(seconds, 'second');
  if (seconds < SECONDS_PER_HOUR) return format(Math.floor(seconds / SECONDS_PER_MINUTE), 'minute');
  if (seconds < SECONDS_PER_DAY) return format(Math.floor(seconds / SECONDS_PER_HOUR), 'hour');
  if (days < DAYS_PER_MONTH) return format(days, 'day');
  if (days < DAYS_PER_YEAR) return format(Math.floor(days / DAYS_PER_MONTH), 'month');
  return format(Math.floor(days / DAYS_PER_YEAR), 'year');
}

/** Whole days since a date, as the console's key age columns show them: "53 days". */
export function formatAgeInDays(isoDate: string | null | undefined, now = Date.now()): string {
  const date = parseDate(isoDate);
  if (!date) return EMPTY_VALUE;
  const elapsedSeconds = (now - date.getTime()) / MILLISECONDS_PER_SECOND;
  const days = Math.max(0, Math.floor(elapsedSeconds / SECONDS_PER_DAY));
  return `${days} day${days === 1 ? '' : 's'}`;
}

/**
 * "2026-01-15 (10 months ago)", as in the Create user groups table, or "2027-01-08 (in 20 days)".
 */
export function formatDateWithAge(isoDate: string | null | undefined, now = Date.now()): string {
  const date = parseDate(isoDate);
  if (!date) return EMPTY_VALUE;
  const day = [date.getFullYear(), padTwoDigits(date.getMonth() + 1), padTwoDigits(date.getDate())];
  return `${day.join('-')} (${formatTimeAgo(isoDate, now)})`;
}

/** "1 hour", "12 hours", "1.5 hours". */
export function formatSessionDuration(seconds: number): string {
  const hours = seconds / SECONDS_PER_HOUR;
  if (hours >= 1) {
    // One decimal, as in "1.5 hours"
    const rounded = Math.round(hours * DECIMAL_FACTOR) / DECIMAL_FACTOR;
    return `${rounded} hour${rounded === 1 ? '' : 's'}`;
  }
  const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function formatEntityType(type: EntityType): string {
  return ENTITY_TYPE_LABELS[type];
}

/** The Policies list "Used as" column: "Permissions policy (4)", or "None". */
export function formatUsedAs(
  policy: Pick<PolicySummary, 'attachmentCount' | 'permissionsBoundaryUsageCount'>,
): string {
  const uses = [];
  if (policy.attachmentCount > 0) uses.push(`Permissions policy (${policy.attachmentCount})`);
  if (policy.permissionsBoundaryUsageCount > 0) {
    uses.push(`Permissions boundary (${policy.permissionsBoundaryUsageCount})`);
  }
  return uses.length > 0 ? uses.join(', ') : 'None';
}

/** Service-linked role policies are not offered when attaching permissions, as in the console. */
export function isAttachablePolicy(policy: Pick<PolicySummary, 'path' | 'isAttachable'>): boolean {
  return policy.isAttachable && !policy.path.startsWith(SERVICE_LINKED_ROLE_POLICY_PATH);
}

export function matchesTypeFilter(type: AttachedPolicyType, filterValue: string): boolean {
  return filterValue === ALL_TYPES_OPTION.value || type === filterValue;
}

/** Policy documents as the console shows them: pretty-printed with 4-space indents. */
export function formatPolicyDocument(document: string): string {
  try {
    return JSON.stringify(JSON.parse(document), null, POLICY_INDENT);
  } catch {
    return document;
  }
}

/** The editor's "6042 of 6144 characters remaining" counts every character but whitespace. */
export function countPolicyCharacters(document: string): number {
  return document.replace(/\s/g, '').length;
}
