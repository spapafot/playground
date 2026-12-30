import { parseWholeNumber } from '../../../utils/duration';

export interface NumberRange {
  min: number;
  max: number;
}

export const RETRY_RANGE: NumberRange = { min: 0, max: 7200 };
export const DEFAULT_RETRY_SECONDS = '300';

export function findNumberError(text: string, { min, max }: NumberRange): string | undefined {
  const value = parseWholeNumber(text);
  return value !== null && value >= min && value <= max
    ? undefined
    : `Enter a whole number from ${min} to ${max}.`;
}
