import { EMPTY_VALUE } from '../../../config';
import { formatMemory, formatStorage, formatVcpus } from '../lightsail-format';
import type { DatabaseBundle } from '../lightsail-types';

export type DatabaseEngine = 'mysql' | 'postgres';

export const DATABASE_ENGINES: readonly DatabaseEngine[] = ['mysql', 'postgres'];

const ENGINE_LABELS: Record<DatabaseEngine, string> = { mysql: 'MySQL', postgres: 'PostgreSQL' };

/** The text under the chosen engine: MySQL's is the console's, PostgreSQL's a convention. */
export const ENGINE_DESCRIPTIONS: Record<DatabaseEngine, string> = {
  mysql:
    'MySQL is the most popular open source database in the world. MySQL on Lightsail offers the features of the MySQL community edition. It provides the flexibility to easily scale compute resources or storage capacity for your database.',
  postgres: 'PostgreSQL is a powerful, open source object-relational database system.',
};

export const DEFAULT_MASTER_USERNAME = 'dbmasteruser';
export const DEFAULT_MASTER_DATABASE_NAME = 'dbmaster';
const DEFAULT_NAME_PREFIX = 'Database-';

// Lightsail's resource names: a letter or digit at both ends, letters, digits, _ and - between
const RESOURCE_NAME_PATTERN = /^\w[\w-]*\w$/;
const MAX_RESOURCE_NAME_LENGTH = 255;
const MASTER_NAME_PATTERN = /^[A-Za-z]\w*$/;
// Printable ASCII without a space, '/', '"' or '@'
const PASSWORD_PATTERN = /^[\x21\x23-\x2e\x30-\x3f\x41-\x7e]+$/;
const MIN_PASSWORD_LENGTH = 8;
const BACKUP_WINDOW_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/;
const DAY_TIME = '(mon|tue|wed|thu|fri|sat|sun):([01]\\d|2[0-3]):[0-5]\\d';
const MAINTENANCE_WINDOW_PATTERN = new RegExp(`^${DAY_TIME}-${DAY_TIME}$`, 'i');
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
const MIN_BACKUP_WINDOW_MINUTES = 30;

/** The emulator's limits per engine (probed 2026-11-21); MySQL's are AWS's too. */
export const ENGINE_LIMITS: Record<
  DatabaseEngine,
  { maxUsernameLength: number; maxPasswordLength: number; maxDatabaseNameLength: number }
> = {
  mysql: { maxUsernameLength: 16, maxPasswordLength: 41, maxDatabaseNameLength: 64 },
  postgres: { maxUsernameLength: 63, maxPasswordLength: 128, maxDatabaseNameLength: 63 },
};

export function toDatabaseEngine(engine: string | null | undefined): DatabaseEngine | null {
  return engine === 'mysql' || engine === 'postgres' ? engine : null;
}

export function engineLabel(engine: string | null | undefined): string {
  const known = toDatabaseEngine(engine);
  return known ? ENGINE_LABELS[known] : (engine ?? EMPTY_VALUE);
}

/** "MySQL 8.4.11", "PostgreSQL 18.6". */
export function formatEngine(
  engine: string | null | undefined,
  version: string | null | undefined,
): string {
  if (!engine) return EMPTY_VALUE;
  return version ? `${engineLabel(engine)} ${version}` : engineLabel(engine);
}

/** The plan line of the cards and the database header: "1 GB RAM, 2 vCPUs, 40 GB SSD". */
export function formatDatabasePlan(hardware: {
  ramSizeInGb: number | null;
  cpuCount: number | null;
  diskSizeInGb: number | null;
}): string {
  const { ramSizeInGb, cpuCount, diskSizeInGb } = hardware;
  if (ramSizeInGb === null || cpuCount === null || diskSizeInGb === null) return EMPTY_VALUE;
  return `${formatMemory(ramSizeInGb)} RAM, ${formatVcpus(cpuCount)}, ${formatStorage(diskSizeInGb)} SSD`;
}

/** The create form's default name: "Database-1", or the first number no database uses yet. */
export function nextDatabaseName(existingNames: readonly string[]): string {
  const taken = new Set(existingNames.map((name) => name.toLowerCase()));
  let number = 1;
  while (taken.has(`${DEFAULT_NAME_PREFIX}${number}`.toLowerCase())) number += 1;
  return `${DEFAULT_NAME_PREFIX}${number}`;
}

/** A snapshot name like the console's: "<database>-<milliseconds since 1970>". */
export function defaultSnapshotName(databaseName: string, now: Date = new Date()): string {
  return `${databaseName}-${now.getTime()}`;
}

export function resourceNameError(name: string, resource: string): string | null {
  if (!name) return `Enter a ${resource} name.`;
  if (name.length > MAX_RESOURCE_NAME_LENGTH || !RESOURCE_NAME_PATTERN.test(name)) {
    return `The ${resource} name must be 2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number.`;
  }
  return null;
}

export function masterUsernameError(username: string, engine: DatabaseEngine): string | null {
  const { maxUsernameLength } = ENGINE_LIMITS[engine];
  if (!username) return 'Enter a user name.';
  if (username.length > maxUsernameLength || !MASTER_NAME_PATTERN.test(username)) {
    return `The user name must be 1 to ${maxUsernameLength} characters: letters, numbers and underscores, starting with a letter.`;
  }
  return null;
}

export function masterDatabaseNameError(name: string, engine: DatabaseEngine): string | null {
  const { maxDatabaseNameLength } = ENGINE_LIMITS[engine];
  if (!name) return 'Enter a database name.';
  if (name.length > maxDatabaseNameLength || !MASTER_NAME_PATTERN.test(name)) {
    return `The database name must be 1 to ${maxDatabaseNameLength} characters: letters, numbers and underscores, starting with a letter.`;
  }
  return null;
}

export function passwordConstraint(engine: DatabaseEngine): string {
  return `${MIN_PASSWORD_LENGTH} to ${ENGINE_LIMITS[engine].maxPasswordLength} printable ASCII characters. Can't contain a space, /, " or @.`;
}

export function passwordError(password: string, engine: DatabaseEngine): string | null {
  const { maxPasswordLength } = ENGINE_LIMITS[engine];
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > maxPasswordLength ||
    !PASSWORD_PATTERN.test(password)
  ) {
    return `The password must be ${MIN_PASSWORD_LENGTH} to ${maxPasswordLength} printable ASCII characters, without a space, /, " or @.`;
  }
  return null;
}

function minutesOf(hours: string, minutes: string): number {
  return Number(hours) * MINUTES_PER_HOUR + Number(minutes);
}

/** hh24:mi-hh24:mi in UTC, at least 30 minutes long (it may wrap past midnight). */
export function backupWindowError(window: string): string | null {
  const match = BACKUP_WINDOW_PATTERN.exec(window);
  if (!match) return 'Use the hh24:mi-hh24:mi format in UTC, for example 03:00-03:30.';
  const [, startHours, startMinutes, endHours, endMinutes] = match;
  const start = minutesOf(startHours ?? '0', startMinutes ?? '0');
  const end = minutesOf(endHours ?? '0', endMinutes ?? '0');
  const length = (end - start + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return length < MIN_BACKUP_WINDOW_MINUTES ? 'The window must be at least 30 minutes.' : null;
}

export function maintenanceWindowError(window: string): string | null {
  return MAINTENANCE_WINDOW_PATTERN.test(window)
    ? null
    : 'Use the ddd:hh24:mi-ddd:hh24:mi format in UTC, for example Tue:11:30-Tue:12:00.';
}

export type PlanSortField = 'price' | 'memory' | 'processing' | 'storage' | 'transfer';

export const PLAN_SORT_OPTIONS: readonly { value: PlanSortField; label: string }[] = [
  { value: 'price', label: 'Price per month' },
  { value: 'memory', label: 'Memory' },
  { value: 'processing', label: 'Processing' },
  { value: 'storage', label: 'Storage' },
  { value: 'transfer', label: 'Transfer' },
];

const SORT_VALUE: Record<PlanSortField, (bundle: DatabaseBundle) => number> = {
  price: (bundle) => bundle.price,
  memory: (bundle) => bundle.ramSizeInGb,
  processing: (bundle) => bundle.cpuCount,
  storage: (bundle) => bundle.diskSizeInGb,
  transfer: (bundle) => bundle.transferPerMonthInGb,
};

/** The plans of one tab (Standard or High Availability), smallest first by the sort field. */
export function sortedPlans(
  bundles: readonly DatabaseBundle[],
  highAvailability: boolean,
  sortBy: PlanSortField,
): DatabaseBundle[] {
  const value = SORT_VALUE[sortBy];
  return bundles
    .filter((bundle) => bundle.isHighAvailability === highAvailability)
    .sort((first, second) => value(first) - value(second) || first.price - second.price);
}

/**
 * The plan of the other tab with the same size: micro_2_0 <-> micro_ha_2_0. Falls back to the
 * tab's cheapest plan.
 */
export function counterpartPlan(
  bundles: readonly DatabaseBundle[],
  bundleId: string,
  highAvailability: boolean,
): string | null {
  const counterpartId = highAvailability
    ? bundleId.replace(/_(\d+_\d+)$/, '_ha_$1')
    : bundleId.replace('_ha_', '_');
  const plans = sortedPlans(bundles, highAvailability, 'price');
  return (
    plans.find((bundle) => bundle.bundleId === counterpartId)?.bundleId ??
    plans[0]?.bundleId ??
    null
  );
}
