/**
 * JSON texts whose numbers stay as they are written. A double cannot hold every number, so
 * JSON.parse and JSON.stringify alone would show and save other ones.
 */

/**
 * The parts of JSON that TypeScript's library does not have yet. A browser from before 2025 may
 * not have them either: a text is then shown as it came.
 */
type SourceReviver = (key: string, value: unknown, context?: { source: string }) => unknown;
const parseWithSource = JSON.parse as (text: string, reviver: SourceReviver) => unknown;
const { rawJSON } = JSON as unknown as { rawJSON: (text: string) => unknown };

/** The document of a text for JSON.stringify, which writes its numbers as they were. */
function readJson(text: string, change: (value: object) => object = (value) => value): unknown {
  return parseWithSource(text, (_key, value, context) => {
    if (typeof value === 'number') return rawJSON(context?.source ?? String(value));
    return typeof value === 'object' && value !== null ? change(value) : value;
  });
}

/** A document indented for reading, or the text as it is when it is not JSON. */
export function formatJsonText(text: string): string {
  try {
    return JSON.stringify(readJson(text), null, 2);
  } catch {
    return text;
  }
}

function sortKeys(value: object): object {
  if (Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * A document on one line with its keys in order: equal for texts that hold the same, whatever
 * their layout. The service returns the keys in another order each time.
 */
export function comparableJson(text: string): string {
  try {
    return JSON.stringify(readJson(text, sortKeys));
  } catch {
    return text;
  }
}

export function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

const SMALLEST_WHOLE_NUMBER = -(2n ** 63n);
const LARGEST_WHOLE_NUMBER = 2n ** 64n - 1n;
const MAX_SHOWN_DIGITS = 40;
const NUMBER_PARTS = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

/** Equal for two ways to write one number, such as 1500 and 1.50e3. */
function numberValue(source: string): string {
  const [, sign = '', whole = '', fraction = '', exponent = '0'] = NUMBER_PARTS.exec(source) ?? [];
  const digits = (whole + fraction).replace(/^0+/, '');
  const significant = digits.replace(/0+$/, '');
  if (!significant) return '0';
  const zeros = digits.length - significant.length;
  return `${sign}${significant}e${Number(exponent) - fraction.length + zeros}`;
}

/** The service keeps whole numbers of 64 bits, and the others as a double. */
function isKept(source: string): boolean {
  if (/^-?\d+$/.test(source)) {
    const whole = BigInt(source);
    if (whole >= SMALLEST_WHOLE_NUMBER && whole <= LARGEST_WHOLE_NUMBER) return true;
  }
  return numberValue(source) === numberValue(String(Number(source)));
}

/** Why the service would store another number than one in a JSON text, or null. */
export function numberError(text: string): string | null {
  const changed: string[] = [];
  parseWithSource(text, (_key, value, context) => {
    if (typeof value === 'number' && context && !isKept(context.source)) {
      changed.push(context.source);
    }
    return value;
  });
  const [first] = changed;
  if (first === undefined) return null;
  const shown = first.length > MAX_SHOWN_DIGITS ? `${first.slice(0, MAX_SHOWN_DIGITS)}...` : first;
  return `The service cannot keep every digit of ${shown}. Use fewer digits, or put it in quotes.`;
}
