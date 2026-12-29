import type { WafJson } from '../waf-types';
import { groupsIn, textIn } from './json-members';

export interface TransformationDraft {
  type: string;
  /** Its place in the order. A stored one keeps its number. */
  priority: number;
}

export const NO_TRANSFORMATION: readonly TransformationDraft[] = [{ type: 'NONE', priority: 0 }];

interface TransformationText {
  type: string;
  label: string;
  description: string;
}

/** In the order and with the texts of the console. */
export const TRANSFORMATIONS: readonly TransformationText[] = [
  ['NONE', 'None', 'Inspect the web request as received, without any text transformations.'],
  [
    'COMPRESS_WHITE_SPACE',
    'Compress whitespace',
    'Replace multiple spaces with one space, and replace whitespace characters (tab, newline, carriage return, formfeed, vertical tab, non-breaking space) with a space.',
  ],
  [
    'HTML_ENTITY_DECODE',
    'HTML entity decode',
    'Replace HTML-encoded characters (numeric or named entities) with their decoded characters.',
  ],
  ['LOWERCASE', 'Lowercase', 'Convert uppercase letters (A-Z) to lowercase (a-z).'],
  ['UPPERCASE', 'Uppercase', 'Convert lowercase letters (a-z) to uppercase (A-Z).'],
  [
    'CMD_LINE',
    'Command line',
    'Normalize OS command-line syntax by removing quoting and escape characters and collapsing spaces.',
  ],
  [
    'CMD_LINE_UNIX',
    'Command Line Unix',
    'Apply Unix-specific command-line normalization to mitigate evasion using Unix formatting.',
  ],
  [
    'CMD_LINE_WIN',
    'Command Line Win',
    'Apply Windows-specific command-line normalization to mitigate evasion using Windows formatting.',
  ],
  ['URL_DECODE', 'URL decode', 'Decode a URL-encoded value.'],
  ['BASE64_DECODE', 'Base64 decode', 'Decode a Base64-encoded string.'],
  ['HEX_DECODE', 'Hex decode', 'Decode a string of hexadecimal characters into binary.'],
  ['MD5', 'MD5', 'Calculate an MD5 hash from the input, returned as raw binary.'],
  ['SHA256', 'SHA256', 'Calculate a SHA-256 hash from the input, returned as raw binary.'],
  [
    'REPLACE_COMMENTS',
    'Replace comments',
    'Replace each C-style comment (/* ... */) with a single space.',
  ],
  [
    'REMOVE_COMMENTS_CHAR',
    'Remove Comment characters',
    'Remove common comment characters from the input: /*, */, --, and #.',
  ],
  [
    'ESCAPE_SEQ_DECODE',
    'Escape sequences decode',
    'Decode ANSI C escape sequences such as \\a, \\b, \\n, \\r, \\t, \\xHH (hexadecimal), and \\0OOO (octal).',
  ],
  ['SQL_HEX_DECODE', 'SQL hex decode', 'Decode SQL hex data (for example, 0x414243 to ABC).'],
  ['CSS_DECODE', 'CSS decode', 'Decode characters encoded using CSS 2.x escape rules.'],
  ['JS_DECODE', 'JS decode', 'Decode JavaScript escape sequences.'],
  [
    'JS_DECODE_EXT',
    'JS Decode Extension',
    'Decode JavaScript escape sequences including Unicode, while preserving file path separators.',
  ],
  [
    'NORMALIZE_PATH',
    'Normalize path',
    "Remove multiple slashes, directory self-references, and back-references that aren't at the beginning of the input.",
  ],
  [
    'NORMALIZE_PATH_WIN',
    'Normalize path Windows',
    'Convert backslashes to forward slashes and then apply Normalize path.',
  ],
  ['REMOVE_NULLS', 'Remove nulls', 'Remove all NULL bytes from the input.'],
  ['REMOVE_WHITESPACE', 'Remove Whitespace', 'Remove all whitespace characters from the input.'],
  [
    'REPLACE_NULLS',
    'Replace nulls',
    'Replace each NULL byte in the input with a space character (ASCII 0x20).',
  ],
  [
    'BASE64_DECODE_EXT',
    'Base64 decode extension',
    "Decode a Base64-encoded string, ignoring characters that aren't valid.",
  ],
  [
    'URL_DECODE_UNI',
    'URL decode Unicode',
    'Decode as a URL-encoded value, with support for Microsoft-specific %u encoding.',
  ],
  ['UTF8_TO_UNICODE', 'UTF8 to Unicode', 'Convert all UTF-8 character sequences to Unicode.'],
  ['TRIM', 'Trim', 'Remove whitespace from both the left and right sides of the input.'],
  ['TRIM_LEFT', 'Trim left', 'Remove whitespace from the left side of the input.'],
  ['TRIM_RIGHT', 'Trim right', 'Remove whitespace from the right side of the input.'],
].map(([type = '', label = '', description = '']) => ({ type, label, description }));

export function parseTransformations(content: WafJson): TransformationDraft[] {
  return groupsIn(content, 'TextTransformations').map((transformation) => ({
    type: textIn(transformation, 'Type'),
    priority: Number(transformation.Priority),
  }));
}

export function buildTransformations(transformations: readonly TransformationDraft[]): WafJson[] {
  return transformations.map(({ type, priority }) => ({ Priority: priority, Type: type }));
}

/** The number after the highest one, so that a new transformation comes last. */
export function nextPriority(transformations: readonly TransformationDraft[]): number {
  return Math.max(-1, ...transformations.map(({ priority }) => priority)) + 1;
}
