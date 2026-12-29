import { type DurationValue, secondsToDuration, type TimeUnit } from '../../../utils/duration';

export const DURATION_UNITS = ['seconds', 'minutes', 'hours'] as const satisfies TimeUnit[];

export function durationOf(seconds: number | null): DurationValue {
  return seconds === null
    ? { amount: '', unit: 'minutes' }
    : secondsToDuration(seconds, DURATION_UNITS);
}

/** "15 minutes", or nothing for an empty field. */
export function describeDuration({ amount, unit }: DurationValue): string {
  return amount ? `${amount} ${unit}` : '';
}
