import { toCsv } from '../../cloudwatch/logs/logs-export';
import { MISSING_VALUE } from '../ec2-format';

/** Without it Excel reads the file in the system's code page and garbles other alphabets. */
const BYTE_ORDER_MARK = '\ufeff';
const FORMULA_START_PATTERN = /^[=+\-@\t\r]/;

/**
 * Text that a user typed (a name, a description, a tag), safe to open in a spreadsheet: one that
 * starts like a formula gets an apostrophe in front, so that it stays text.
 */
export function toCsvText(text: string | null | undefined): string {
  if (!text) return MISSING_VALUE;
  return text !== MISSING_VALUE && FORMULA_START_PATTERN.test(text) ? `'${text}` : text;
}

/** The content of a CSV file with a header line. */
export function toCsvFile(
  columns: readonly string[],
  rows: ReadonlyArray<readonly string[]>,
): string {
  return `${BYTE_ORDER_MARK}${toCsv(columns, rows)}`;
}
