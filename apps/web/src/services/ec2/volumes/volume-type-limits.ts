import type { VolumeTypeName } from './volumes-types';

interface Range {
  min: number;
  max: number;
  default: number;
}

export interface VolumeTypeLimits {
  value: VolumeTypeName;
  /** The console's option label, for example "General Purpose SSD (gp3)". */
  label: string;
  minSizeGiB: number;
  maxSizeGiB: number;
  /** Provisioned IOPS; null where the type has none (gp2 derives them from the size). */
  iops: Range | null;
  /** The provisioned IOPS grow with the size; null where the type has none. */
  maxIopsPerGiB: number | null;
  /** MiB/s; gp3 only. */
  throughput: Range | null;
  /** io1 and io2 can be attached to several instances. */
  supportsMultiAttach: boolean;
}

export const DEFAULT_VOLUME_TYPE: VolumeTypeName = 'gp3';
export const DEFAULT_SIZE_GIB = 100;

// gp2 has a baseline of 3 IOPS per GiB, at least 100 and at most 16000
const GP2_IOPS_PER_GIB = 3;
const GP2_MIN_IOPS = 100;
const GP2_MAX_IOPS = 16_000;
/** MiB/s of a gp3 volume. */
const MAX_THROUGHPUT_PER_IOPS = 0.25;

/** EBS limits per type: gp3 as captured, the others from the EBS documentation. */
export const VOLUME_TYPE_LIMITS: readonly VolumeTypeLimits[] = [
  {
    value: 'gp3',
    label: 'General Purpose SSD (gp3)',
    minSizeGiB: 1,
    maxSizeGiB: 65_536,
    iops: { min: 3000, max: 80_000, default: 3000 },
    maxIopsPerGiB: 500,
    throughput: { min: 125, max: 2000, default: 125 },
    supportsMultiAttach: false,
  },
  {
    value: 'gp2',
    label: 'General Purpose SSD (gp2)',
    minSizeGiB: 1,
    maxSizeGiB: 16_384,
    iops: null,
    maxIopsPerGiB: null,
    throughput: null,
    supportsMultiAttach: false,
  },
  {
    value: 'io1',
    label: 'Provisioned IOPS SSD (io1)',
    minSizeGiB: 4,
    maxSizeGiB: 16_384,
    iops: { min: 100, max: 64_000, default: 3000 },
    maxIopsPerGiB: 50,
    throughput: null,
    supportsMultiAttach: true,
  },
  {
    value: 'io2',
    label: 'Provisioned IOPS SSD (io2)',
    minSizeGiB: 4,
    maxSizeGiB: 65_536,
    iops: { min: 100, max: 256_000, default: 3000 },
    maxIopsPerGiB: 1000,
    throughput: null,
    supportsMultiAttach: true,
  },
  {
    value: 'sc1',
    label: 'Cold HDD (sc1)',
    minSizeGiB: 125,
    maxSizeGiB: 16_384,
    iops: null,
    maxIopsPerGiB: null,
    throughput: null,
    supportsMultiAttach: false,
  },
  {
    value: 'st1',
    label: 'Throughput Optimized HDD (st1)',
    minSizeGiB: 125,
    maxSizeGiB: 16_384,
    iops: null,
    maxIopsPerGiB: null,
    throughput: null,
    supportsMultiAttach: false,
  },
  {
    value: 'standard',
    label: 'Magnetic (standard)',
    minSizeGiB: 1,
    maxSizeGiB: 1024,
    iops: null,
    maxIopsPerGiB: null,
    throughput: null,
    supportsMultiAttach: false,
  },
];

export const NOT_APPLICABLE = 'Not applicable';
export const GP2_IOPS_DESCRIPTION =
  'Baseline of 3 IOPS per GiB with a minimum of 100 IOPS, burstable to 3000 IOPS.';

export function limitsOf(volumeType: string | null | undefined): VolumeTypeLimits {
  return (
    VOLUME_TYPE_LIMITS.find((limits) => limits.value === volumeType) ??
    (VOLUME_TYPE_LIMITS[0] as VolumeTypeLimits)
  );
}

export function volumeTypeLabel(volumeType: string | null | undefined): string {
  return VOLUME_TYPE_LIMITS.find((limits) => limits.value === volumeType)?.label ?? '-';
}

export function gp2Iops(sizeGiB: number): number {
  return Math.min(GP2_MAX_IOPS, Math.max(GP2_MIN_IOPS, GP2_IOPS_PER_GIB * sizeGiB));
}

/** The most IOPS of a volume of this size. The minimum of the type is there at every size. */
function maxIops(limits: VolumeTypeLimits, sizeGiB: number): number {
  if (!limits.iops || limits.maxIopsPerGiB === null) return 0;
  return Math.min(limits.iops.max, Math.max(limits.iops.min, limits.maxIopsPerGiB * sizeGiB));
}

function tooManyIops(limits: VolumeTypeLimits, sizeGiB: number): string {
  const most = maxIops(limits, sizeGiB);
  const reason = most === limits.iops?.min ? '' : ` (${limits.maxIopsPerGiB} per GiB)`;
  return `A volume of ${sizeGiB} GiB can have at most ${most} IOPS${reason}.`;
}

export function sizeConstraint(limits: VolumeTypeLimits): string {
  return `Min: ${limits.minSizeGiB} GiB, Max: ${limits.maxSizeGiB} GiB.`;
}

export function iopsConstraint(limits: VolumeTypeLimits): string {
  if (limits.value === 'gp2') return GP2_IOPS_DESCRIPTION;
  if (!limits.iops) return NOT_APPLICABLE;
  return `Min: ${limits.iops.min} IOPS, Max: ${limits.iops.max} IOPS.`;
}

export function throughputConstraint(limits: VolumeTypeLimits): string {
  if (!limits.throughput) return NOT_APPLICABLE;
  const { min, max } = limits.throughput;
  return `Min: ${min} MiB, Max: ${max} MiB. Baseline: ${min} MiB/s.`;
}

/** The volume settings fields as the user types them. */
export interface VolumeSettingsDraft {
  volumeType: VolumeTypeName;
  size: string;
  iops: string;
  throughput: string;
}

export interface VolumeSettingsErrors {
  size?: string;
  iops?: string;
  throughput?: string;
}

export interface VolumeSettings {
  volumeType: VolumeTypeName;
  sizeGiB: number;
  iops?: number;
  throughput?: number;
}

export function defaultVolumeSettingsDraft(): VolumeSettingsDraft {
  const limits = limitsOf(DEFAULT_VOLUME_TYPE);
  return {
    volumeType: DEFAULT_VOLUME_TYPE,
    size: String(DEFAULT_SIZE_GIB),
    iops: String(limits.iops?.default ?? ''),
    throughput: String(limits.throughput?.default ?? ''),
  };
}

/** A new type keeps the size where it fits and resets IOPS and throughput to its defaults. */
export function changeVolumeType(
  draft: VolumeSettingsDraft,
  volumeType: VolumeTypeName,
): VolumeSettingsDraft {
  const limits = limitsOf(volumeType);
  const size = Number(draft.size);
  const fittedSize = Number.isFinite(size)
    ? Math.min(limits.maxSizeGiB, Math.max(limits.minSizeGiB, size))
    : limits.minSizeGiB;
  return {
    volumeType,
    size: String(fittedSize),
    iops: limits.iops ? String(Math.min(limits.iops.default, maxIops(limits, fittedSize))) : '',
    throughput: String(limits.throughput?.default ?? ''),
  };
}

function wholeNumberIn(text: string, min: number, max: number): boolean {
  const value = Number(text);
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max;
}

/**
 * The field errors of a draft. minSizeGiB lets Modify volume refuse a smaller size; minSizeSource
 * names what that size belongs to when it is not the volume itself.
 */
export function validateVolumeSettings(
  draft: VolumeSettingsDraft,
  options: { minSizeGiB?: number; minSizeSource?: string } = {},
): VolumeSettingsErrors {
  const limits = limitsOf(draft.volumeType);
  const errors: VolumeSettingsErrors = {};
  const size = Number(draft.size);
  const minSize = Math.max(limits.minSizeGiB, options.minSizeGiB ?? 0);
  if (!wholeNumberIn(draft.size, minSize, limits.maxSizeGiB)) {
    errors.size =
      options.minSizeGiB !== undefined && Number(draft.size) < options.minSizeGiB
        ? options.minSizeSource
          ? `The size must be at least the ${options.minSizeSource} size of ${options.minSizeGiB} GiB.`
          : `The new size must be at least the current size of ${options.minSizeGiB} GiB.`
        : `Enter a size from ${limits.minSizeGiB} to ${limits.maxSizeGiB} GiB.`;
  }
  if (limits.iops && !wholeNumberIn(draft.iops, limits.iops.min, limits.iops.max)) {
    errors.iops = `Enter IOPS from ${limits.iops.min} to ${limits.iops.max}.`;
  } else if (limits.iops && !errors.size && Number(draft.iops) > maxIops(limits, size)) {
    errors.iops = tooManyIops(limits, size);
  }
  if (
    limits.throughput &&
    !wholeNumberIn(draft.throughput, limits.throughput.min, limits.throughput.max)
  ) {
    errors.throughput = `Enter a throughput from ${limits.throughput.min} to ${limits.throughput.max} MiB/s.`;
  } else if (
    limits.throughput &&
    !errors.iops &&
    Number(draft.throughput) > Number(draft.iops) * MAX_THROUGHPUT_PER_IOPS
  ) {
    const maxThroughput = Math.floor(Number(draft.iops) * MAX_THROUGHPUT_PER_IOPS);
    errors.throughput = `With ${draft.iops} IOPS, the throughput can be at most ${maxThroughput} MiB/s (${MAX_THROUGHPUT_PER_IOPS} per IOPS).`;
  }
  return errors;
}

/** The API input of a valid draft: IOPS and throughput only where the type has them. */
export function toVolumeSettings(draft: VolumeSettingsDraft): VolumeSettings {
  const limits = limitsOf(draft.volumeType);
  return {
    volumeType: draft.volumeType,
    sizeGiB: Number(draft.size),
    iops: limits.iops ? Number(draft.iops) : undefined,
    throughput: limits.throughput ? Number(draft.throughput) : undefined,
  };
}
