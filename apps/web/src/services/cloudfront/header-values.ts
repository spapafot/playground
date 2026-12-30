/** What a header can carry: ASCII without control characters, except for a tab. */
const SENDABLE_PATTERN = /^[\t\x20-\x7e]*$/;
const NON_ASCII_PATTERN = /[^\p{ASCII}]/u;
const LINE_BREAKS_PATTERN = /\s*[\r\n]+\s*/g;

export const HEADER_VALUE_ERROR =
  'A header can have only ASCII characters: no letters with accents and no line breaks.';

export function isHeaderValue(value: string): boolean {
  return SENDABLE_PATTERN.test(value);
}

/** For a value that is typed over several lines, which a header can't have. */
export function joinLines(value: string): string {
  return value.trim().replace(LINE_BREAKS_PATTERN, ' ');
}

/** What a stored value does to the responses of the behaviors that use its policy. */
export function responseHeaderProblem(name: string, value: string): string | undefined {
  if (isHeaderValue(value)) return undefined;
  return NON_ASCII_PATTERN.test(value)
    ? `The value of ${name} has characters that aren't ASCII. The emulator answers every request to a cache behavior with this policy with the status 500.`
    : `The value of ${name} has a line break or another control character, so viewers don't get this header.`;
}

export function originHeaderProblem(name: string, value: string): string | undefined {
  return isHeaderValue(value)
    ? undefined
    : `The value of ${name} has a line break or characters that aren't ASCII. The emulator answers every request to this origin with the status 502.`;
}
