import type { BlueprintSummary, InstanceBundle } from '../../lightsail-types';

export type PlatformId = 'linux-apps' | 'windows' | 'linux-os';
export type SizeSortId = 'price' | 'memory' | 'processing' | 'storage' | 'transfer';

export interface PlatformTile {
  id: PlatformId;
  label: string;
  description: string;
}

export interface SizeOption {
  bundle: InstanceBundle;
  /** Why the size is disabled, or null when it can be picked. */
  unavailableReason: string | null;
}

/** The blueprint or snapshot a size must fit. */
export interface ImageRequirements {
  platform: string | null;
  minPower: number;
  /** A snapshot's disk size; sizes with a smaller disk cannot hold it. */
  minDiskSizeInGb?: number | null;
}

const WINDOWS_PLATFORM = 'WINDOWS';
const LINUX_PLATFORM = 'LINUX_UNIX';
const APP_BLUEPRINT_TYPE = 'app';
export const MAX_INSTANCE_COUNT = 20;
export const MAX_LAUNCH_SCRIPT_LENGTH = 16_384;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 255;
const NAME_PATTERN = /^\w[\w-]*\w$/;
export const NOT_AVAILABLE_FOR_BLUEPRINT = 'Not available for selected blueprint';
export const NOT_AVAILABLE_FOR_SNAPSHOT = 'Not available for selected snapshot';

/** The console's platform tiles, in its order, with its texts. */
export const PLATFORMS: readonly PlatformTile[] = [
  {
    id: 'linux-apps',
    label: 'Linux apps',
    description: 'Pre-configured apps like WordPress, Node.js, and LAMP on Linux',
  },
  {
    id: 'windows',
    label: 'Microsoft Windows',
    description: 'Windows Server with or without pre-configured apps',
  },
  {
    id: 'linux-os',
    label: 'Linux operating system',
    description: 'Start fresh with Amazon Linux, Ubuntu, Debian, or other Linux distributions',
  },
];

/** The "Sort by" options (convention: the option list was not captured). */
export const SIZE_SORT_OPTIONS: readonly { value: SizeSortId; label: string }[] = [
  { value: 'price', label: 'Price per month' },
  { value: 'memory', label: 'Memory' },
  { value: 'processing', label: 'Processing' },
  { value: 'storage', label: 'Storage' },
  { value: 'transfer', label: 'Transfer' },
];

const SORT_KEYS: Record<SizeSortId, (bundle: InstanceBundle) => number> = {
  price: (bundle) => bundle.price,
  memory: (bundle) => bundle.ramSizeInGb,
  processing: (bundle) => bundle.cpuCount,
  storage: (bundle) => bundle.diskSizeInGb,
  transfer: (bundle) => bundle.transferPerMonthInGb,
};

/** Windows for a Windows blueprint, else Linux apps (type "app") or Linux operating system. */
export function platformOf(blueprint: BlueprintSummary): PlatformId {
  if (blueprint.platform === WINDOWS_PLATFORM) return 'windows';
  return blueprint.type === APP_BLUEPRINT_TYPE ? 'linux-apps' : 'linux-os';
}

export function blueprintsOf(
  blueprints: readonly BlueprintSummary[],
  platform: PlatformId,
): BlueprintSummary[] {
  return blueprints.filter((blueprint) => platformOf(blueprint) === platform);
}

export function formatBlueprintCount(count: number): string {
  return `${count} ${count === 1 ? 'blueprint' : 'blueprints'}`;
}

/** Memory- and compute-optimized bundle IDs start with m_ or c_, for example m_large_1_0. */
const OPTIMIZED_BUNDLE_ID_PATTERN = /^[mc]_/;

/**
 * The page offers the console's default plan, general purpose and dual-stack, without the plan
 * type and network type choices. Since emulator release 1.0.1111 GetBundles also lists IPv6-only
 * bundles (no public IPv4 address) and memory-optimized ones, which those choices would offer.
 */
function isGeneralPurposeDualStack(bundle: InstanceBundle): boolean {
  return bundle.publicIpv4AddressCount !== 0 && !OPTIMIZED_BUNDLE_ID_PATTERN.test(bundle.bundleId);
}

/**
 * The sizes for an image: only general purpose dual-stack bundles of its platform, and those below its minimum power (or
 * with a disk smaller than the snapshot) disabled with the console's reason. Sorted by the key,
 * then by price.
 */
export function sizeOptions(
  bundles: readonly InstanceBundle[],
  image: ImageRequirements,
  sortBy: SizeSortId,
): SizeOption[] {
  const platform = image.platform ?? LINUX_PLATFORM;
  const sortKey = SORT_KEYS[sortBy];
  return bundles
    .filter((bundle) => isGeneralPurposeDualStack(bundle))
    .filter((bundle) => bundle.supportedPlatforms.includes(platform))
    .map((bundle) => {
      let unavailableReason: string | null = null;
      if (bundle.power < image.minPower) unavailableReason = NOT_AVAILABLE_FOR_BLUEPRINT;
      else if (image.minDiskSizeInGb && bundle.diskSizeInGb < image.minDiskSizeInGb) {
        unavailableReason = NOT_AVAILABLE_FOR_SNAPSHOT;
      }
      return { bundle, unavailableReason };
    })
    .sort(
      (first, second) =>
        sortKey(first.bundle) - sortKey(second.bundle) || first.bundle.price - second.bundle.price,
    );
}

/** The cheapest size that can be picked, or null when there is none. */
export function cheapestAvailableBundleId(options: readonly SizeOption[]): string | null {
  const available = options
    .filter((option) => option.unavailableReason === null)
    .sort((first, second) => first.bundle.price - second.bundle.price);
  return available[0]?.bundle.bundleId ?? null;
}

/** The API's resourceNameSchema rule (instances, key pairs, static IPs), or null when valid. */
export function resourceNameError(name: string, emptyMessage: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return emptyMessage;
  if (trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH) {
    return `Use ${MIN_NAME_LENGTH} to ${MAX_NAME_LENGTH} characters.`;
  }
  if (!NAME_PATTERN.test(trimmed)) {
    return 'Use letters, numbers, underscores and hyphens; start and end with a letter or number.';
  }
  return null;
}

export function instanceNameError(name: string): string | null {
  return resourceNameError(name, 'Enter an instance name.');
}

/** Whole numbers from 1 to MAX_INSTANCE_COUNT, or null when the text is not one. */
export function parseInstanceCount(text: string): number | null {
  const count = Number(text);
  return Number.isInteger(count) && count >= 1 && count <= MAX_INSTANCE_COUNT ? count : null;
}
