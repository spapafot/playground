/** How a field shows the characters that a single line can't show or that it could not take. */
const ESCAPES: readonly (readonly [character: string, typed: string])[] = [
  ['\\', '\\\\'],
  ['\n', '\\n'],
  ['\r', '\\r'],
  ['\t', '\\t'],
];

export function showDelimiter(delimiter: string): string {
  return delimiter.replace(
    /[\\\n\r\t]/g,
    (character) => ESCAPES.find(([escaped]) => escaped === character)?.[1] ?? character,
  );
}

export function readDelimiter(typed: string): string {
  return typed.replace(
    /\\[\\nrt]/g,
    (escape) => ESCAPES.find(([, written]) => written === escape)?.[0] ?? escape,
  );
}
