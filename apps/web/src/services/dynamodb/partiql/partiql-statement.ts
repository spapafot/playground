/**
 * Items one Run or "Retrieve next page" asks for. Without a limit the emulator returns a whole
 * table in one answer, which can be far more than a browser can draw.
 */
export const PARTIQL_FETCH_LIMIT = 1000;

// PartiQL quotes names with double quotes and escapes a quote inside a name by doubling it
const QUOTED_NAME = '"((?:[^"]|"")+)"';
const PLAIN_NAME = '([A-Za-z0-9_.-]+)';
const FROM_TABLE = new RegExp(`\\bFROM\\s+(?:${QUOTED_NAME}|${PLAIN_NAME})`, 'i');
const SELECT_START = /^\s*select\b/i;

/** Quotes the name the way PartiQL needs for names with dots or hyphens. */
export function selectAllStatement(tableName: string): string {
  return `SELECT * FROM "${tableName.replaceAll('"', '""')}"`;
}

export function isSelectStatement(statement: string): boolean {
  return SELECT_START.test(statement);
}

/**
 * The table a statement reads, for putting its key columns first. A name such as
 * "orders"."by-status" reads an index of orders, so only the first part counts.
 */
export function tableNameOfStatement(statement: string): string | null {
  const match = FROM_TABLE.exec(statement);
  if (!match) {
    return null;
  }
  return match[1] !== undefined ? match[1].replaceAll('""', '"') : (match[2] ?? null);
}
