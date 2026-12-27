import { EMPTY_VALUE } from '../../../config';
import { formatPrice, formatStorage, formatTransfer } from '../lightsail-format';
import type { BucketBundle } from '../lightsail-types';
import type { BucketSummary, ObjectVersioning } from './storage-types';

/** Lightsail's bucket names: 3 to 54 lower-case letters, digits and hyphens. */
export const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,52}[a-z0-9]$/;
const BUCKET_NAME_SUFFIX_LENGTH = 6;
const LOWER_CASE_LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const DEFAULT_BUCKET_NAME_PREFIX = 'bucket-';

const RESOURCE_NAME_PATTERN = /^\w[\w-]*\w$/;
const MAX_RESOURCE_NAME_LENGTH = 255;
const DEFAULT_DISK_NAME_PREFIX = 'Disk-';

export const MIN_DISK_SIZE_GB = 8;
export const MAX_DISK_SIZE_GB = 16_384;
/** The size tiles of "Choose your disk size", as captured. */
export const DISK_SIZE_TILES_GB = [8, 32, 64, 128, 256] as const;
/** "Block storage costs 0.10 USD per allocated GB per month." */
export const DISK_PRICE_PER_GB_USD = 0.1;

const BYTES_PER_UNIT = 1024;
const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

// Additional disks take /dev/xvdf to /dev/xvdp first, then /dev/xvdb to /dev/xvde; the system
// disk is /dev/xvda
const DISK_DEVICE_LETTERS = 'fghijklmnopbcde';

const sizeFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const diskSizeFormatter = new Intl.NumberFormat('en-US');

/** The form's default bucket name: "bucket-" plus six random lower-case letters. */
export function randomBucketName(random: () => number = Math.random): string {
  let suffix = '';
  for (let index = 0; index < BUCKET_NAME_SUFFIX_LENGTH; index += 1) {
    suffix += LOWER_CASE_LETTERS[Math.floor(random() * LOWER_CASE_LETTERS.length)];
  }
  return `${DEFAULT_BUCKET_NAME_PREFIX}${suffix}`;
}

export function bucketNameError(name: string, existingNames: readonly string[]): string | null {
  if (!name) return 'Enter a bucket name.';
  if (!BUCKET_NAME_PATTERN.test(name)) {
    return 'The bucket name must be 3 to 54 lower-case letters, numbers and hyphens, starting and ending with a letter or number.';
  }
  if (existingNames.includes(name)) return `A bucket named ${name} already exists.`;
  return null;
}

/** A name for a snapshot of one day, with the resource name cut where both are too long. */
export function datedSnapshotName(resourceName: string, date: string): string {
  const suffix = `-${date}`;
  return `${resourceName.slice(0, MAX_RESOURCE_NAME_LENGTH - suffix.length)}${suffix}`;
}

/** A Lightsail resource name (disks, snapshots): letters, digits, "_" and "-". */
export function resourceNameError(name: string, resource: string): string | null {
  if (!name) return `Enter a ${resource} name.`;
  if (name.length > MAX_RESOURCE_NAME_LENGTH || !RESOURCE_NAME_PATTERN.test(name)) {
    return `The ${resource} name must be 2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number.`;
  }
  return null;
}

/** "Disk-1", or the first "Disk-<n>" that no disk uses. */
export function nextDiskName(existingNames: readonly string[]): string {
  const taken = new Set(existingNames.map((name) => name.toLowerCase()));
  let number = 1;
  while (taken.has(`${DEFAULT_DISK_NAME_PREFIX}${number}`.toLowerCase())) number += 1;
  return `${DEFAULT_DISK_NAME_PREFIX}${number}`;
}

/** A snapshot name like the console's: "<disk>-<milliseconds since 1970>". */
export function defaultSnapshotName(diskName: string, now: Date = new Date()): string {
  return `${diskName}-${now.getTime()}`;
}

/** "0.80 USD", "1,638.40 USD": block storage at 0.10 USD per GB. */
export function formatDiskPrice(sizeInGb: number): string {
  const price = sizeInGb * DISK_PRICE_PER_GB_USD;
  return `${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}

/** "8 GB", "16,384 GB". */
export function formatDiskSize(sizeInGb: number): string {
  return `${diskSizeFormatter.format(sizeInGb)} GB`;
}

/** The custom size field's error; a disk from a snapshot is at least the snapshot's size. */
export function diskSizeError(
  sizeText: string,
  minimumGb: number = MIN_DISK_SIZE_GB,
): string | null {
  const size = Number(sizeText);
  const lowest = Math.max(minimumGb, MIN_DISK_SIZE_GB);
  if (!sizeText.trim() || !Number.isInteger(size) || size < lowest || size > MAX_DISK_SIZE_GB) {
    return `Enter a whole number of GB from ${diskSizeFormatter.format(lowest)} to ${diskSizeFormatter.format(MAX_DISK_SIZE_GB)}.`;
  }
  return null;
}

/** The first free device path for another disk on an instance, or null when all are used. */
export function nextFreeDiskPath(usedPaths: readonly (string | null)[]): string | null {
  const used = new Set(usedPaths);
  const letter = [...DISK_DEVICE_LETTERS].find((candidate) => !used.has(`/dev/xvd${candidate}`));
  return letter ? `/dev/xvd${letter}` : null;
}

/** Object sizes as the console lists them: "0 B", "11 B", "2.2 KB", "1.5 MB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return `0 ${SIZE_UNITS[0]}`;
  const unitIndex = Math.min(
    Math.floor(Math.log(bytes) / Math.log(BYTES_PER_UNIT)),
    SIZE_UNITS.length - 1,
  );
  return `${sizeFormatter.format(bytes / BYTES_PER_UNIT ** unitIndex)} ${SIZE_UNITS[unitIndex]}`;
}

/** The bucket plan in lists and headers: "5 GB storage, 25 GB transfer ($1 USD per month)". */
export function formatBucketPlan(
  bundle: BucketBundle | undefined,
  bundleId: string | null,
): string {
  if (!bundle) return bundleId ?? EMPTY_VALUE;
  return `${formatStorage(bundle.storagePerMonthInGb)} storage, ${formatTransfer(bundle.transferPerMonthInGb)} transfer (${formatPrice(bundle.price)} USD per month)`;
}

const VERSIONING_LABELS: Record<ObjectVersioning, string> = {
  NeverEnabled: 'Off',
  Enabled: 'On',
  Suspended: 'Suspended',
};

export function formatVersioning(versioning: ObjectVersioning): string {
  return VERSIONING_LABELS[versioning];
}

export function formatBucketAccess(bucket: Pick<BucketSummary, 'accessRules'>): string {
  return bucket.accessRules.getObject === 'public'
    ? 'Public (read-only)'
    : 'All objects are private';
}

export interface FolderCrumb {
  name: string;
  prefix: string;
}

/** "docs/2026/" -> [{ docs, "docs/" }, { 2026, "docs/2026/" }]. */
export function splitPrefix(prefix: string): FolderCrumb[] {
  const names = prefix.split('/').filter(Boolean);
  return names.map((name, index) => ({
    name,
    prefix: `${names.slice(0, index + 1).join('/')}/`,
  }));
}

export function matchCountText(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}
