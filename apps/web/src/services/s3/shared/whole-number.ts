interface WholeNumberRange {
  min: number;
  max?: number;
}

/** Checks the text of a number input. */
export function wholeNumberError(text: string, { min, max }: WholeNumberRange): string | undefined {
  const value = Number(text);
  const isInRange =
    text.trim() !== '' && Number.isInteger(value) && value >= min && value <= (max ?? Infinity);
  if (isInRange) return undefined;
  return max === undefined
    ? `Enter a whole number of ${min} or more.`
    : `Enter a whole number from ${min} to ${max}.`;
}
