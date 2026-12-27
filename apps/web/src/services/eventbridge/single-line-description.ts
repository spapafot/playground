const MAX_DESCRIPTION_LENGTH = 512;
const LINE_BREAK_PATTERN = /[\n\r\u2028\u2029]/;

/**
 * EventBridge refuses a line break in the description of an archive, a replay, a connection, an
 * API destination and a pipe, but not in that of a bus, a rule or a schedule.
 */
export function singleLineDescriptionError(description: string): string | undefined {
  const text = description.trim();
  if (text.length > MAX_DESCRIPTION_LENGTH) {
    return `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  return LINE_BREAK_PATTERN.test(text) ? "The description can't have line breaks." : undefined;
}
