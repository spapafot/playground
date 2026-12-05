/**
 * Returns the reason a text is not valid JSON, or undefined when it parses. Blank text counts
 * as valid, so optional fields decide for themselves whether a value is required.
 */
export function getJsonErrorText(text: string): string | undefined {
  if (!text.trim()) {
    return undefined;
  }
  try {
    JSON.parse(text);
    return undefined;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return `Invalid JSON: ${reason}`;
  }
}
