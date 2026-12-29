import type { InstanceTypeSearch, NumberRange } from '../shared/ec2-shared-types';

export type FinderParameterId = 'vcpus' | 'memoryGiB' | 'storageGb' | 'networkGbps';

interface FinderParameterInfo {
  id: FinderParameterId;
  /** As the console words it, with the unit. */
  label: string;
  isWhole?: boolean;
  /** The highest number that the emulator can read. */
  highest?: number;
  /** What the numbers are compared with, where that is not plain. */
  hint?: string;
}

/** The "Advanced parameters" of the console, in its order. */
export const FINDER_PARAMETERS: readonly FinderParameterInfo[] = [
  { id: 'vcpus', label: 'Number of vCPUs', isWhole: true, highest: 2_147_483_647 },
  { id: 'memoryGiB', label: 'Memory (GiB)', highest: 2_097_151 },
  {
    id: 'storageGb',
    label: 'Instance storage (GB)',
    hint: 'Only instance types with instance storage match.',
  },
  {
    id: 'networkGbps',
    label: 'Network performance (Gb/s)',
    hint: 'The baseline bandwidth. "Up to" speeds are bursts above it.',
  },
];

export const CPU_MANUFACTURERS = [
  { value: 'intel', label: 'Intel' },
  { value: 'amd', label: 'AMD' },
  { value: 'amazon-web-services', label: 'AWS' },
  { value: 'apple', label: 'Apple' },
] as const;

/** One added parameter with its two texts. An empty text is no limit. */
export interface FinderParameterDraft {
  id: FinderParameterId;
  min: string;
  max: string;
}

export interface FinderDraft {
  /** Null for "No preference". */
  cpuManufacturer: string | null;
  parameters: FinderParameterDraft[];
}

export const EMPTY_FINDER_DRAFT: FinderDraft = { cpuManufacturer: null, parameters: [] };

export function parameterInfo(id: FinderParameterId): FinderParameterInfo {
  return FINDER_PARAMETERS.find((parameter) => parameter.id === id) as FinderParameterInfo;
}

function toLimit(text: string): number | undefined {
  return text.trim() === '' ? undefined : Number(text);
}

export function parameterError({ id, min, max }: FinderParameterDraft): string | undefined {
  const { isWhole = false, highest = Number.POSITIVE_INFINITY } = parameterInfo(id);
  const limits = [toLimit(min), toLimit(max)];
  const isValid = (limit: number | undefined) =>
    limit === undefined || (isWhole ? Number.isSafeInteger(limit) : Number.isFinite(limit));
  if (!limits.every((limit) => isValid(limit) && (limit ?? 0) >= 0)) {
    return isWhole ? 'Enter whole numbers, 0 or more.' : 'Enter numbers, 0 or more.';
  }
  if (limits.some((limit) => (limit ?? 0) > highest)) {
    return `Enter ${highest.toLocaleString('en-US')} or less.`;
  }
  const [from = 0, to = Number.POSITIVE_INFINITY] = limits;
  return from > to ? 'The minimum is above the maximum.' : undefined;
}

export function toInstanceTypeSearch(
  { cpuManufacturer, parameters }: FinderDraft,
  architecture: string | null,
): InstanceTypeSearch {
  const ranges: Partial<Record<FinderParameterId, NumberRange>> = {};
  for (const { id, min, max } of parameters) {
    const range = { min: toLimit(min), max: toLimit(max) };
    // Instance storage without limits would still leave out the types that have none
    if (range.min !== undefined || range.max !== undefined) ranges[id] = range;
  }
  return {
    architecture: architecture ?? undefined,
    cpuManufacturer: cpuManufacturer ?? undefined,
    ...ranges,
  };
}

/** "Up to 12.5 Gigabit", "4x 100 Gigabit"; a word such as "Moderate" has no number. */
const BANDWIDTH_PATTERN = /(?:(\d+)x )?(\d+(?:\.\d+)?) Gigabit/;

/** Sorts the network performance by speed: the text would put 100 before 25. */
export function gigabitsOf(networkPerformance: string | null): number {
  const [, cards = '1', gigabits = '0'] = networkPerformance?.match(BANDWIDTH_PATTERN) ?? [];
  return Number(cards) * Number(gigabits);
}
