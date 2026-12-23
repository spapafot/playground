const WHOLE_NUMBER_PATTERN = /^\d+$/;

/** The message for a number field that takes whole numbers from min to max, or null. */
export function wholeNumberError(text: string, min: number, max: number): string | null {
  const value = Number(text);
  if (WHOLE_NUMBER_PATTERN.test(text.trim()) && value >= min && value <= max) return null;
  return min === max ? `Enter ${min}.` : `Enter a whole number from ${min} to ${max}.`;
}
