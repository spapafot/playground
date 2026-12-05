/**
 * Form checks that mirror what the emulator (and Cognito) refuse, so a form reports the problem
 * next to its field. Each returns the error text, or undefined when the value is fine.
 */

const EMAIL_ADDRESS_PATTERN = /^[\p{L}\p{M}\p{S}\p{N}\p{P}]+@[\p{L}\p{M}\p{S}\p{N}\p{P}]+$/u;
const WHOLE_NUMBER_PATTERN = /^-?\d+$/;

export function validateEmailAddress(value: string, isRequired: boolean): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return isRequired ? 'Enter an email address.' : undefined;
  return EMAIL_ADDRESS_PATTERN.test(trimmed)
    ? undefined
    : 'Enter an email address such as name@example.com.';
}

/** The number in a text field, or null when it is empty or not a whole number. */
export function parseWholeNumber(value: string): number | null {
  const trimmed = value.trim();
  return WHOLE_NUMBER_PATTERN.test(trimmed) ? Number(trimmed) : null;
}

export function validateWholeNumberInRange(
  value: string,
  minimum: number,
  maximum: number,
): string | undefined {
  const number = parseWholeNumber(value);
  if (number === null || number < minimum || number > maximum) {
    return `Enter a whole number from ${minimum} to ${maximum}.`;
  }
  return undefined;
}

/** Null for an empty optional field, so the API leaves the setting out. */
export function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
