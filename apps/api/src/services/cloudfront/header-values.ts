import { invalidInputError } from './cloudfront-errors.js';

/** ASCII without control characters, except for a tab. */
const SENDABLE_PATTERN = /^[\t\x20-\x7e]*$/;

/**
 * CloudFront takes any text, and then leaves the header out or fails every request. `stored` are
 * values that it has already. They stay, because they must not block a change of another setting.
 */
export function assertHeaderValues(
  name: string,
  values: readonly string[],
  stored: readonly string[] = [],
): void {
  if (values.every((value) => SENDABLE_PATTERN.test(value) || stored.includes(value))) return;
  throw invalidInputError(
    `The value of ${name} can have only ASCII characters: no letters with accents and no line breaks.`,
  );
}

/** The same for a list of headers with a name. */
export function assertCustomHeaders(
  headers: readonly { name: string; value: string }[],
  stored: readonly { value: string }[],
): void {
  const storedValues = stored.map(({ value }) => value);
  for (const { name, value } of headers) assertHeaderValues(name, [value], storedValues);
}
