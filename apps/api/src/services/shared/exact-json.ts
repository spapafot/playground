/**
 * JSON whose numbers stay as they are written. A double cannot hold every whole number of a
 * document, so JSON.parse alone would change some of them.
 */

/** The parts of JSON that TypeScript's library does not have yet. */
type SourceReviver = (key: string, value: unknown, context: { source: string }) => unknown;
const parseWithSource = JSON.parse as (text: string, reviver: SourceReviver) => unknown;
const { rawJSON, isRawJSON } = JSON as unknown as {
  rawJSON: (text: string) => unknown;
  isRawJSON: (value: unknown) => value is { rawJSON: string };
};

/** The SDK's class for a decimal that a double cannot hold exactly. */
function isExactDecimal(value: unknown): value is { string: string } {
  return typeof value === 'object' && value !== null && 'type' in value && 'string' in value
    ? value.type === 'bigDecimal' && Object.getPrototypeOf(value) !== Object.prototype
    : false;
}

/** The JSON text of a document that the SDK read, with the numbers of the service. */
export function toJsonText(document: unknown): string {
  return JSON.stringify(document, (_key, value: unknown) => {
    if (typeof value === 'bigint') return rawJSON(String(value));
    return isExactDecimal(value) ? rawJSON(value.string) : value;
  });
}

/** A document for the SDK, which sends a BigInt as the whole number that it is. */
export function fromJsonText(text: string): unknown {
  return parseWithSource(text, (_key, value, { source }) =>
    typeof value === 'number' && !Number.isSafeInteger(value) && /^-?\d+$/.test(source)
      ? BigInt(source)
      : value,
  );
}

/** A document to change and write again with JSON.stringify: 1.0 stays 1.0, and 1e400 stays too. */
export function parseWithNumberTexts(text: string): unknown {
  return parseWithSource(text, (_key, value, { source }) =>
    typeof value === 'number' ? rawJSON(source) : value,
  );
}

/** Turns the numbers under `keys` at the top of a JSON object into strings, and changes nothing else. */
export function quoteTopLevelNumbers(text: string, keys: readonly string[]): string {
  const document = parseWithNumberTexts(text);
  if (typeof document !== 'object' || document === null) return text;
  const quoted = Object.entries(document).map(([key, value]) => [
    key,
    keys.includes(key) && isRawJSON(value) ? value.rawJSON : (value as unknown),
  ]);
  return JSON.stringify(Object.fromEntries(quoted));
}
