/** How the editor text is read: MySQL treats `#` as a comment anywhere and `\` as an escape. */
export type SqlDialect = 'postgres' | 'mysql';

const DOLLAR_QUOTE = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/;
const IDENTIFIER_CHAR = /[A-Za-z0-9_]/;
const WHITESPACE = /\s/;

/** The index just past the closing quote of the quoted text starting at `start`. */
function quoteEnd(text: string, start: number, quote: string, backslashEscapes: boolean): number {
  let index = start + 1;
  while (index < text.length) {
    const char = text[index];
    if (backslashEscapes && char === '\\') {
      index += 2;
      continue;
    }
    if (char === quote) {
      // A doubled quote is an escaped quote inside the text
      if (text[index + 1] === quote) {
        index += 2;
        continue;
      }
      return index + 1;
    }
    index += 1;
  }
  return text.length;
}

/** The PostgreSQL dollar-quoted text ($$...$$, $body$...$body$) starting at `start`, if any. */
function dollarQuoteEnd(text: string, start: number): number | null {
  if (IDENTIFIER_CHAR.test(text[start - 1] ?? '')) return null;
  const match = DOLLAR_QUOTE.exec(text.slice(start));
  if (!match) return null;
  const tag = match[0];
  const close = text.indexOf(tag, start + tag.length);
  return close === -1 ? text.length : close + tag.length;
}

/**
 * Splits editor text into the statements the Data API runs one at a time: on `;` outside
 * quotes and comments. Comments are removed (the emulator answers "Multistatements aren't
 * supported." for a call that holds only a comment), so comment-only parts disappear.
 * PostgreSQL `#` is an operator, so there it starts a comment only before any code on its
 * line, as in the console's default text.
 */
export function splitSqlStatements(text: string, dialect: SqlDialect): string[] {
  const statements: string[] = [];
  const backslashEscapes = dialect === 'mysql';
  let current = '';
  let lineHasCode = false;
  let index = 0;

  function finishStatement(): void {
    const statement = current.trim();
    if (statement) statements.push(statement);
    current = '';
    lineHasCode = false;
  }

  while (index < text.length) {
    const char = text[index] ?? '';
    const next = text[index + 1];
    const startsLineComment =
      (char === '-' && next === '-') || (char === '#' && (dialect === 'mysql' || !lineHasCode));
    if (startsLineComment) {
      const lineEnd = text.indexOf('\n', index);
      index = lineEnd === -1 ? text.length : lineEnd;
      continue;
    }
    if (char === '/' && next === '*') {
      const commentEnd = text.indexOf('*/', index + 2);
      index = commentEnd === -1 ? text.length : commentEnd + 2;
      current += ' ';
      continue;
    }
    if (char === ';') {
      finishStatement();
      index += 1;
      continue;
    }
    if (char === "'" || char === '"' || (char === '`' && dialect === 'mysql')) {
      const end = quoteEnd(text, index, char, backslashEscapes && char !== '`');
      current += text.slice(index, end);
      lineHasCode = true;
      index = end;
      continue;
    }
    if (char === '$' && dialect === 'postgres') {
      const end = dollarQuoteEnd(text, index);
      if (end !== null) {
        current += text.slice(index, end);
        lineHasCode = true;
        index = end;
        continue;
      }
    }
    if (char === '\n') {
      lineHasCode = false;
    } else if (!WHITESPACE.test(char)) {
      lineHasCode = true;
    }
    current += char;
    index += 1;
  }
  finishStatement();
  return statements;
}

export function dialectOf(engine: string): SqlDialect {
  return engine.includes('mysql') ? 'mysql' : 'postgres';
}
