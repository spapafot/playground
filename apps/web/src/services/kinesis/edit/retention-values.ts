import { parseWholeNumber, type TimeUnit } from '../../../utils/duration';

const HOURS_PER_DAY = 24;
const MIN_HOURS = 24;
const MAX_HOURS = 8760;

export const RETENTION_DAYS = [1, 7, 30, 90, 180, 365] as const;
export const CUSTOM_RETENTION = 'custom';

export interface RetentionValues {
  /** A number of days, or CUSTOM_RETENTION. */
  choice: string;
  amount: string;
  unit: TimeUnit;
}

export function toRetentionValues(hours: number): RetentionValues {
  const days = hours / HOURS_PER_DAY;
  const isWholeDays = Number.isInteger(days);
  return {
    choice: RETENTION_DAYS.some((preset) => preset === days) ? String(days) : CUSTOM_RETENTION,
    amount: String(isWholeDays ? days : hours),
    unit: isWholeDays ? 'days' : 'hours',
  };
}

/** Null for a custom period that is no whole number. */
export function toRetentionHours({ choice, amount, unit }: RetentionValues): number | null {
  if (choice !== CUSTOM_RETENTION) return Number(choice) * HOURS_PER_DAY;
  const number = parseWholeNumber(amount);
  return number === null || unit === 'hours' ? number : number * HOURS_PER_DAY;
}

export function findRetentionError(values: RetentionValues): string | undefined {
  const hours = toRetentionHours(values);
  if (hours !== null && hours >= MIN_HOURS && hours <= MAX_HOURS) return undefined;
  return values.unit === 'hours'
    ? `Enter a whole number of hours from ${MIN_HOURS} to ${MAX_HOURS}.`
    : `Enter a whole number of days from 1 to ${MAX_HOURS / HOURS_PER_DAY}.`;
}
