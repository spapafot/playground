import type { AttributeValue, Item, KeyAttribute } from '../dynamodb-types';
import type { KeySchema } from './item-keys';

/** Long sets, lists and maps are cut here so one cell cannot stretch the whole grid. */
export const MAX_CELL_TEXT_LENGTH = 100;
const ELLIPSIS = '...';

export interface ItemColumn {
  attributeName: string;
  /** Set for key attributes, whose headers show the type. */
  keyAttribute: KeyAttribute | null;
}

function truncate(text: string): string {
  return text.length > MAX_CELL_TEXT_LENGTH
    ? `${text.slice(0, MAX_CELL_TEXT_LENGTH - ELLIPSIS.length)}${ELLIPSIS}`
    : text;
}

/**
 * How Explore items shows one value: scalars as text, booleans and null as words, and sets,
 * lists and maps as compact DynamoDB JSON.
 */
export function formatCellValue(value: AttributeValue | undefined): string {
  if (value === undefined) return '';
  if ('S' in value) return value.S;
  if ('N' in value) return value.N;
  if ('B' in value) return value.B;
  if ('BOOL' in value) return value.BOOL ? 'true' : 'false';
  if ('NULL' in value) return 'null';
  return truncate(JSON.stringify(value));
}

/**
 * The key attributes first (those of the chosen index, then the table's), then every other
 * attribute name found on the page in alphabetical order.
 */
export function buildItemColumns(items: readonly Item[], keySchemas: KeySchema[]): ItemColumn[] {
  const keyColumns: ItemColumn[] = [];
  for (const keySchema of keySchemas) {
    for (const keyAttribute of [keySchema.partitionKey, keySchema.sortKey]) {
      if (
        keyAttribute &&
        !keyColumns.some((column) => column.attributeName === keyAttribute.name)
      ) {
        keyColumns.push({ attributeName: keyAttribute.name, keyAttribute });
      }
    }
  }
  const keyNames = new Set(keyColumns.map((column) => column.attributeName));
  const otherNames = new Set<string>();
  for (const item of items) {
    for (const attributeName of Object.keys(item)) {
      if (!keyNames.has(attributeName)) {
        otherNames.add(attributeName);
      }
    }
  }
  const otherColumns = [...otherNames]
    .sort((first, second) => first.localeCompare(second))
    .map((attributeName) => ({ attributeName, keyAttribute: null }));
  return [...keyColumns, ...otherColumns];
}
