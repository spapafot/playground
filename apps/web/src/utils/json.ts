import { hashKey } from '@tanstack/react-query';

/** A JSON number as its text writes it. JSON.stringify writes it back with every digit. */
export interface RawJsonNumber {
  readonly rawJSON: string;
}

/**
 * The parts of JSON that TypeScript's library does not have yet. A browser from before 2025 may
 * not have them either: numbers are then read as doubles.
 */
interface ExactJson {
  parse: (
    text: string,
    reviver: (key: string, value: unknown, context?: { source?: string }) => unknown,
  ) => unknown;
  rawJSON?: (text: string) => RawJsonNumber;
  isRawJSON?: (value: unknown) => boolean;
}

const exactJson = JSON as unknown as ExactJson;
const JSON_NUMBER_PATTERN = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;
const DEFAULT_INDENT = 2;

export function isRawJsonNumber(value: unknown): value is RawJsonNumber {
  return exactJson.isRawJSON?.(value) ?? false;
}

/** The number that a text writes, or null when it is not a JSON number or the browser is too old. */
export function toRawJsonNumber(text: string): RawJsonNumber | null {
  return JSON_NUMBER_PATTERN.test(text) ? (exactJson.rawJSON?.(text) ?? null) : null;
}

/**
 * JSON.parse for a document that is shown or saved again. A double cannot hold every number, such
 * as 12345678901234567890, so a number that would come back as another text is kept as written.
 */
export function parseExactJson(text: string): unknown {
  return exactJson.parse(text, (_key, value, context) => {
    const source = context?.source;
    if (typeof value !== 'number' || source === undefined || String(value) === source) {
      return value;
    }
    return toRawJsonNumber(source) ?? value;
  });
}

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

// Braces, and every string with the colon that makes it a key
const BRACES_AND_STRINGS = /[{}]|"(?:[^"\\]|\\.)*"(\s*:)?/g;

/**
 * The first key that valid JSON text has twice in one object, or null. JSON.parse keeps only the
 * last of them, so such a text must not be written again from its parsed form.
 */
export function findRepeatedKey(text: string): string | null {
  const openObjects: Set<string>[] = [];
  for (const [token, colon] of text.matchAll(BRACES_AND_STRINGS)) {
    if (token === '{') openObjects.push(new Set());
    else if (token === '}') openObjects.pop();
    else if (colon) {
      const key = JSON.parse(token.slice(0, -colon.length)) as string;
      const keys = openObjects.at(-1);
      if (keys?.has(key)) return key;
      keys?.add(key);
    }
  }
  return null;
}

/**
 * A JSON document indented for reading, such as a policy the emulator stores in its own layout.
 * Its numbers keep every digit. Text that is not JSON, or that would lose a repeated key, comes
 * back as it is.
 */
export function indentJson(text: string, indent = DEFAULT_INDENT): string {
  try {
    const document = parseExactJson(text);
    return findRepeatedKey(text) === null ? JSON.stringify(document, null, indent) : text;
  } catch {
    return text;
  }
}

/**
 * Whether two JSON texts hold the same, whatever their layout and the order of their keys. Text
 * that is not JSON, or that has a key twice, is the same only when it is equal. A form that edits
 * a document uses it to see that the user changed nothing.
 */
export function isSameJson(first: string, second: string): boolean {
  if (first === second) return true;
  try {
    return (
      hashKey([parseExactJson(first)]) === hashKey([parseExactJson(second)]) &&
      findRepeatedKey(first) === null &&
      findRepeatedKey(second) === null
    );
  } catch {
    return false;
  }
}
