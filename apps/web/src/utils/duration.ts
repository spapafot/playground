export type TimeUnit = 'seconds' | 'minutes' | 'hours' | 'days';

export interface DurationValue {
  /** Kept as typed text so the input can hold incomplete or invalid values. */
  amount: string;
  unit: TimeUnit;
}

export const SECONDS_PER_UNIT: Record<TimeUnit, number> = {
  seconds: 1,
  minutes: 60,
  hours: 3600,
  days: 86400,
};

export const TIME_UNIT_LABELS: Record<TimeUnit, string> = {
  seconds: 'Seconds',
  minutes: 'Minutes',
  hours: 'Hours',
  days: 'Days',
};

const SINGULAR_TIME_UNIT_LABELS: Record<TimeUnit, string> = {
  seconds: 'Second',
  minutes: 'Minute',
  hours: 'Hour',
  days: 'Day',
};

const UNITS_LARGEST_FIRST: TimeUnit[] = ['days', 'hours', 'minutes', 'seconds'];
const WHOLE_NUMBER_PATTERN = /^\d+$/;

/** Returns null unless the text is a whole, non-negative number. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  return WHOLE_NUMBER_PATTERN.test(trimmed) ? Number(trimmed) : null;
}

export function durationToSeconds(duration: DurationValue): number | null {
  const amount = parseWholeNumber(duration.amount);
  return amount === null ? null : amount * SECONDS_PER_UNIT[duration.unit];
}

/** Picks the largest allowed unit that represents the seconds without a fraction. */
export function secondsToDuration(
  totalSeconds: number,
  allowedUnits: ReadonlyArray<TimeUnit>,
): DurationValue {
  const unit =
    UNITS_LARGEST_FIRST.filter((candidate) => allowedUnits.includes(candidate)).find(
      (candidate) => totalSeconds > 0 && totalSeconds % SECONDS_PER_UNIT[candidate] === 0,
    ) ?? 'seconds';
  return { amount: String(totalSeconds / SECONDS_PER_UNIT[unit]), unit };
}

/** Formats seconds the way the queue details page does: "30 Seconds", "4 Days", "1 Hour". */
export function formatDurationWithUnit(totalSeconds: number): string {
  const { amount, unit } = secondsToDuration(totalSeconds, UNITS_LARGEST_FIRST);
  const label = amount === '1' ? SINGULAR_TIME_UNIT_LABELS[unit] : TIME_UNIT_LABELS[unit];
  return `${amount} ${label}`;
}
