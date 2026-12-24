import { parseWholeNumber } from '../../../utils/duration';

/** Whether a number field holds a whole number inside the limits; an empty field does not. */
export function isWholeNumberIn(text: string, min: number, max: number): boolean {
  const value = parseWholeNumber(text);
  return value !== null && value >= min && value <= max;
}
