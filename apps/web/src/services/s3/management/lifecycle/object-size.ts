const BYTES_PER_UNIT = 1024;
const WHOLE_NUMBER = /^\d+$/;

/** The units of the console's object size filter, smallest first. */
export const SIZE_UNITS = ['bytes', 'KB', 'MB', 'GB'] as const;
export type SizeUnit = (typeof SIZE_UNITS)[number];

/** An object size while it is edited; an empty value means no limit. */
export interface SizeDraft {
  value: string;
  unit: SizeUnit;
}

export const NO_SIZE: SizeDraft = { value: '', unit: 'bytes' };

/** Shows a size in the largest unit that keeps it a whole number. */
export function toSizeDraft(bytes: number | null): SizeDraft {
  if (bytes === null) return NO_SIZE;
  let value = bytes;
  let unitIndex = 0;
  while (
    value >= BYTES_PER_UNIT &&
    value % BYTES_PER_UNIT === 0 &&
    unitIndex < SIZE_UNITS.length - 1
  ) {
    value /= BYTES_PER_UNIT;
    unitIndex += 1;
  }
  return { value: String(value), unit: SIZE_UNITS[unitIndex] ?? 'bytes' };
}

export function toBytes({ value, unit }: SizeDraft): number | null {
  if (!value.trim()) return null;
  return Number(value) * BYTES_PER_UNIT ** SIZE_UNITS.indexOf(unit);
}

export function getSizeError({ value }: SizeDraft): string | undefined {
  const text = value.trim();
  return text && !WHOLE_NUMBER.test(text) ? 'Enter a whole number.' : undefined;
}

/** "1 byte", "128 bytes", "128 KB". */
export function formatObjectSize(bytes: number): string {
  const { value, unit } = toSizeDraft(bytes);
  return unit === 'bytes' && value === '1' ? '1 byte' : `${value} ${unit}`;
}
