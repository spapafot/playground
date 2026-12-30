import { getJsonErrorText, indentJson } from '../../../utils/json';

/** Control characters that no text has, apart from tab, line feed and carriage return. */
// eslint-disable-next-line no-control-regex
const BINARY_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/;

export interface RecordContent {
  /** The text of the record, or its bytes as base64. */
  text: string;
  isBinary: boolean;
}

/** A record can hold any bytes. What is no UTF-8 text stays as base64. */
export function decodeRecord(base64: string): RecordContent {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    if (!BINARY_PATTERN.test(text)) return { text, isBinary: false };
  } catch {
    // Not UTF-8
  }
  return { text: base64, isBinary: true };
}

/** The data as indented JSON, null when it is none. */
export function recordJson({ text, isBinary }: RecordContent): string | null {
  const isJson = !isBinary && text.trim() !== '' && getJsonErrorText(text) === undefined;
  return isJson ? indentJson(text) : null;
}
