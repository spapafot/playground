import { parseWholeNumber } from '../../../utils/duration';

/** Whether a number field holds a whole number inside the limits; an empty field does not. */
export function isWholeNumberIn(text: string, min: number, max: number): boolean {
  const value = parseWholeNumber(text);
  return value !== null && value >= min && value <= max;
}

/** The message for a number field that takes whole numbers from min to max, or null. */
export function wholeNumberError(text: string, min: number, max: number): string | null {
  if (isWholeNumberIn(text, min, max)) return null;
  return min === max ? `Enter ${min}.` : `Enter a whole number from ${min} to ${max}.`;
}
