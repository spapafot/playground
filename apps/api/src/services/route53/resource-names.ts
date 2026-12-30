const HOSTED_ZONE_PREFIX = '/hostedzone/';
const ESCAPED_BYTE = /\\(\d{3})/g;
const ESCAPED_NON_ASCII = /(?:\\[2-3]\d{2})+/g;
/** A dot inside of a label and a backslash would mean something else without their escape. */
const KEPT_ESCAPES = new Set(['.', '\\']);

/** Without the "/hostedzone/" that Route 53 puts in front. */
export function toHostedZoneId(id: string | undefined): string {
  return (id ?? '').replace(HOSTED_ZONE_PREFIX, '');
}

export function withoutFinalDot(name: string): string {
  return name.replace(/\.$/, '');
}

function readUtf8(escapedBytes: string): string {
  const bytes = [...escapedBytes.matchAll(ESCAPED_BYTE)].map(([, octal]) =>
    Number.parseInt(octal ?? '', 8),
  );
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes));
  } catch {
    return escapedBytes;
  }
}

/**
 * A DNS name as people write it. Route 53 answers with every character other than a-z, 0-9, "-"
 * and "_" as an octal code, for example "\052.example.com." for "*.example.com". Blanks and
 * control characters keep their code: they would be invisible.
 */
export function toReadableName(name: string): string {
  const readable = name
    .replace(ESCAPED_NON_ASCII, readUtf8)
    .replace(ESCAPED_BYTE, (escaped, octal: string) => {
      const code = Number.parseInt(octal, 8);
      const character = String.fromCharCode(code);
      const isVisible = code > 0x20 && code < 0x7f;
      return isVisible && !KEPT_ESCAPES.has(character) ? character : escaped;
    });
  return withoutFinalDot(readable);
}

/** The same key for every way to write a name: "*.Example.com" and "\052.example.com.". */
export function toNameKey(name: string): string {
  return toReadableName(name.trim()).toLowerCase();
}
