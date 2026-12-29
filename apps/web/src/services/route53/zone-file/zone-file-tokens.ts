/** A word of a zone file as it is written, with its quotation marks and escapes. */
export interface Token {
  text: string;
  line: number;
}

/** One record or directive. Parentheses can spread it over several lines. */
export interface Entry {
  line: number;
  /** The line starts with a blank, so the record has the name of the one before. */
  hasNoOwner: boolean;
  tokens: Token[];
}

export class ZoneFileError extends Error {
  readonly line: number;

  constructor(line: number, message: string) {
    super(message);
    this.line = line;
  }
}

const BLANK = /[ \t\f\v]/;

interface Reader {
  text: string;
  position: number;
  line: number;
}

/** Reads to the next blank or special character. A quoted string can hold any of them. */
function readWord(reader: Reader): string {
  const { text } = reader;
  const start = reader.position;
  let isQuoted = false;
  while (reader.position < text.length) {
    const character = text.charAt(reader.position);
    if (character === '\n') break;
    if (character === '\\') {
      // The next character is not special
      reader.position += text.charAt(reader.position + 1) === '\n' ? 1 : 2;
      continue;
    }
    if (character === '"') {
      reader.position += 1;
      isQuoted = !isQuoted;
      // Two strings without a blank between them are two words
      if (!isQuoted && text.charAt(start) === '"') break;
      continue;
    }
    if (!isQuoted && (BLANK.test(character) || character === ';' || '()'.includes(character))) {
      break;
    }
    reader.position += 1;
  }
  if (isQuoted) {
    throw new ZoneFileError(reader.line, 'A quoted string has no closing quotation mark.');
  }
  return text.slice(start, reader.position);
}

function skipComment(reader: Reader): void {
  const end = reader.text.indexOf('\n', reader.position);
  reader.position = end === -1 ? reader.text.length : end;
}

/** Splits a zone file into its entries, without comments, parentheses and empty lines. */
export function readEntries(zoneFile: string): Entry[] {
  const reader: Reader = { text: zoneFile.replace(/\r\n?/g, '\n'), position: 0, line: 1 };
  const entries: Entry[] = [];
  let entry: Entry = { line: 1, hasNoOwner: false, tokens: [] };
  let openedAtLine: number | null = null;
  let isLineStart = true;

  function endEntry(): void {
    if (entry.tokens.length > 0) entries.push(entry);
    entry = { line: reader.line, hasNoOwner: false, tokens: [] };
    isLineStart = true;
  }

  while (reader.position < reader.text.length) {
    const character = reader.text.charAt(reader.position);
    if (character === '\n') {
      reader.position += 1;
      reader.line += 1;
      if (openedAtLine === null) endEntry();
      continue;
    }
    if (BLANK.test(character)) {
      if (isLineStart) entry.hasNoOwner = true;
      isLineStart = false;
      reader.position += 1;
      continue;
    }
    if (character === ';') {
      skipComment(reader);
      continue;
    }
    if (character === '(') {
      if (openedAtLine !== null) {
        throw new ZoneFileError(reader.line, 'A parenthesis is open already.');
      }
      openedAtLine = reader.line;
      isLineStart = false;
      reader.position += 1;
      continue;
    }
    if (character === ')') {
      if (openedAtLine === null) {
        throw new ZoneFileError(reader.line, 'A parenthesis is closed that was not opened.');
      }
      openedAtLine = null;
      reader.position += 1;
      continue;
    }
    isLineStart = false;
    entry.tokens.push({ text: readWord(reader), line: reader.line });
  }
  if (openedAtLine !== null) {
    throw new ZoneFileError(openedAtLine, 'The parenthesis is not closed.');
  }
  endEntry();
  return entries;
}
