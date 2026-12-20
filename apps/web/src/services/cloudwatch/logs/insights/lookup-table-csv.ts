/** CreateLookupTable's limits: the name pattern, 1,024-character descriptions, 10 MB of CSV. */
export const LOOKUP_TABLE_NAME_PATTERN = /^[a-zA-Z0-9_]{1,256}$/;
export const MAX_LOOKUP_TABLE_DESCRIPTION_LENGTH = 1024;
export const MAX_LOOKUP_TABLE_BYTES = 10 * 1024 * 1024;

const QUOTE = '"';
const SEPARATOR = ',';
/** Field names that Logs Insights reads without backticks. */
const PLAIN_FIELD_NAME = /^[A-Za-z_@][\w.@]*$/;

export type CsvParseResult = { rows: string[][] } | { error: string };

/**
 * Reads CSV content as RFC 4180 does: commas between values, double quotes around values that
 * hold commas, quotes or line breaks, and "" for a quote inside them. A final line break ends the
 * last row rather than starting an empty one.
 */
export function parseCsv(text: string): CsvParseResult {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let isQuoted = false;
  let index = 0;
  while (index < text.length) {
    const character = text[index];
    if (isQuoted) {
      if (character === QUOTE && text[index + 1] === QUOTE) {
        value += QUOTE;
        index += 2;
        continue;
      }
      if (character === QUOTE) isQuoted = false;
      else value += character;
      index += 1;
      continue;
    }
    if (character === QUOTE && value === '') {
      isQuoted = true;
    } else if (character === SEPARATOR) {
      row.push(value);
      value = '';
    } else if (character === '\n' || character === '\r') {
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
      if (character === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      value += character;
    }
    index += 1;
  }
  if (isQuoted) return { error: 'A quoted value is not closed. End it with a double quote (").' };
  if (value !== '' || row.length > 0) {
    row.push(value);
    rows.push(row);
  }
  return { rows };
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** The reason the emulator would refuse this CSV content, or null when it takes it. */
export function validateLookupTableCsv(text: string): string | null {
  if (text.trim() === '') return 'Enter the CSV content, with a header row first.';
  if (new TextEncoder().encode(text).length > MAX_LOOKUP_TABLE_BYTES) {
    return 'The CSV content can be up to 10 MB.';
  }
  const parsed = parseCsv(text);
  if ('error' in parsed) return parsed.error;
  const [header = [], ...records] = parsed.rows;
  const seen = new Set<string>();
  for (const column of header) {
    if (seen.has(column)) return `The header row names the column "${column}" twice.`;
    seen.add(column);
  }
  const badRecordIndex = records.findIndex((record) => record.length !== header.length);
  const badRecord = records[badRecordIndex];
  if (badRecord) {
    // Row numbers count the header row as row 1, as the emulator's messages do
    return `Row ${badRecordIndex + 2} has ${pluralize(badRecord.length, 'value', 'values')}, but the header row names ${pluralize(header.length, 'column', 'columns')}.`;
  }
  return null;
}

export function validateLookupTableName(name: string): string | null {
  if (name === '') return 'Enter a table name.';
  if (!LOOKUP_TABLE_NAME_PATTERN.test(name)) {
    return 'The name can have up to 256 letters, numbers and underscores.';
  }
  return null;
}

function queryFieldName(field: string): string {
  return PLAIN_FIELD_NAME.test(field) ? field : `\`${field.replaceAll('`', '``')}\``;
}

/**
 * The lookup command that joins a table on its first column and adds its other columns, for
 * example `| lookup codes code OUTPUT label, team`.
 */
export function lookupCommand(tableName: string, fields: string[]): string {
  const [matchField, ...outputFields] = fields.map(queryFieldName);
  if (matchField === undefined) return `| lookup ${tableName}`;
  const output = outputFields.length > 0 ? ` OUTPUT ${outputFields.join(', ')}` : '';
  return `| lookup ${tableName} ${matchField}${output}`;
}

/** Appends the command to the query on a line of its own. */
export function withLookupCommand(queryText: string, command: string): string {
  const trimmed = queryText.trimEnd();
  return trimmed === '' ? command : `${trimmed}\n${command}`;
}
