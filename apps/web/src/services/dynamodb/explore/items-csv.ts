import type { AttributeValue, Item } from '../dynamodb-types';
import type { ItemColumn } from './item-display';

const CSV_MIME_TYPE = 'text/csv';
// Quotes are needed when a value holds the delimiter, a quote or a line break
const NEEDS_QUOTES = /[",\r\n]/;
// Spreadsheets run a cell that starts with one of these as a formula (CSV injection)
const FORMULA_START = /^[=+\-@\t\r]/;
// A plain number can't be a formula, so negative numbers keep their value
const PLAIN_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** Scalars as their text, other types as DynamoDB JSON, like the console's CSV files. */
function csvValue(value: AttributeValue | undefined): string {
  if (value === undefined) return '';
  if ('S' in value) return value.S;
  if ('N' in value) return value.N;
  if ('B' in value) return value.B;
  if ('BOOL' in value) return value.BOOL ? 'true' : 'false';
  if ('NULL' in value) return '';
  return JSON.stringify(value);
}

/** A leading quote makes spreadsheets show the cell as text instead of running it. */
function neutralizeFormula(text: string): string {
  return FORMULA_START.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
}

function escapeCsv(text: string): string {
  const safeText = neutralizeFormula(text);
  return NEEDS_QUOTES.test(safeText) ? `"${safeText.replaceAll('"', '""')}"` : safeText;
}

/** One header row with the attribute names, then one row per item. */
export function itemsToCsv(items: readonly Item[], columns: readonly ItemColumn[]): string {
  const header = columns.map((column) => escapeCsv(column.attributeName)).join(',');
  const rows = items.map((item) =>
    columns.map((column) => escapeCsv(csvValue(item[column.attributeName]))).join(','),
  );
  return [header, ...rows].join('\r\n');
}

/** Saves the text as a file through a temporary link. */
export function downloadCsv(fileName: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: CSV_MIME_TYPE }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
