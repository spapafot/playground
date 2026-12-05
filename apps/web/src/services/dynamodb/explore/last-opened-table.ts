// Kept for the browser session only, like the console's memory of the open table
let lastOpenedTableName: string | null = null;

/** Called by Explore items and the item editor whenever they show a table. */
export function rememberOpenedTable(tableName: string): void {
  lastOpenedTableName = tableName;
}

export function getLastOpenedTable(): string | null {
  return lastOpenedTableName;
}
