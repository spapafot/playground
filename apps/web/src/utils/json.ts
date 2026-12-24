import { hashKey } from '@tanstack/react-query';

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

/** A JSON document indented for reading, such as a policy the emulator stores in its own layout. */
export function indentJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/**
 * Whether two JSON texts hold the same, whatever their layout and the order of their keys. Text
 * that is not JSON is the same only when it is equal. A form that edits a document uses it to see
 * that the user changed nothing.
 */
export function isSameJson(first: string, second: string): boolean {
  if (first === second) return true;
  try {
    return hashKey([JSON.parse(first)]) === hashKey([JSON.parse(second)]);
  } catch {
    return false;
  }
}
