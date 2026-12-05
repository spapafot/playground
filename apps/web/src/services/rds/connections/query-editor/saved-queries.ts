/** A query saved from the editor; the console keeps these in its own storage. */
export interface SavedQuery {
  id: string;
  name: string;
  description: string;
  sql: string;
  /** The cluster the editor was connected to when the query was saved. */
  database: string | null;
  savedAt: string;
}

const STORAGE_KEY = 'playground.rds.savedQueries';

function isSavedQuery(value: unknown): value is SavedQuery {
  if (typeof value !== 'object' || value === null) return false;
  const query = value as Record<string, unknown>;
  return (
    typeof query.id === 'string' &&
    typeof query.name === 'string' &&
    typeof query.sql === 'string' &&
    typeof query.savedAt === 'string'
  );
}

/** Blocked storage or unreadable data answers no saved queries instead of failing the page. */
export function readSavedQueries(): SavedQuery[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isSavedQuery) : [];
  } catch {
    return [];
  }
}

/** Returns false when the browser refuses to store them (private mode, quota). */
export function writeSavedQueries(queries: readonly SavedQuery[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(queries));
    return true;
  } catch {
    return false;
  }
}

export interface SampleQuery {
  name: string;
  description: string;
  sql: string;
}

/** Statements the emulator's Data API answers on both Aurora engines (convention). */
export const SAMPLE_QUERIES: readonly SampleQuery[] = [
  {
    name: 'List tables',
    description: 'Lists the tables of the current database.',
    sql: 'select * from information_schema.tables;',
  },
  {
    name: 'Create a table',
    description: 'Creates a table with an integer key and a text column.',
    sql: 'create table lc_sample_items (id int primary key, name varchar(100));',
  },
  {
    name: 'Insert rows',
    description: 'Adds two rows to the sample table.',
    sql: "insert into lc_sample_items values (1, 'first');\ninsert into lc_sample_items values (2, 'second');",
  },
  {
    name: 'Query rows',
    description: 'Reads the rows of the sample table.',
    sql: 'select * from lc_sample_items order by id;',
  },
  {
    name: 'Drop the table',
    description: 'Removes the sample table.',
    sql: 'drop table lc_sample_items;',
  },
];
