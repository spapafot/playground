import catalogFile from './instance-types-catalog.json' with { type: 'json' };

/** A catalog cell: numbers and booleans are typed, "-" stays text in text columns. */
export type CatalogValue = string | number | boolean | null;

/** One CSV row by its console column name, for example row['On-Demand Linux pricing']. */
export type CatalogRow = Readonly<Record<string, CatalogValue>>;

const MISSING_TEXT = '-';

/**
 * Built from the console's Instance types CSV export by scripts/data/build-instance-types.mjs
 * (eu-central-1 list prices of 2026-11-14), keyed by instance type.
 */
export const instanceTypeCatalog: ReadonlyMap<string, CatalogRow> = new Map(
  catalogFile.rows.map((values) => {
    const row = Object.fromEntries(
      catalogFile.columns.map((column, index) => [column, values[index] ?? null]),
    );
    return [String(row['Instance type']), row];
  }),
);

export function catalogText(row: CatalogRow, column: string): string | null {
  const value = row[column];
  if (value === null || value === undefined || value === '' || value === MISSING_TEXT) return null;
  return String(value);
}

export function catalogNumber(row: CatalogRow, column: string): number | null {
  const value = row[column];
  return typeof value === 'number' ? value : null;
}

export function catalogBoolean(row: CatalogRow, column: string): boolean | null {
  const value = row[column];
  return typeof value === 'boolean' ? value : null;
}
