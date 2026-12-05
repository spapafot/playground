import { SERVED_ENGINES } from '../shared/rds-dtos.js';

/** The emulator's (and AWS's) largest page for the group describe calls. */
export const GROUPS_MAX_RECORDS = 100;

// A family is an engine name followed by its version ("aurora-postgresql17", "mysql8.0")
const VERSION_START = /^\d/;

/** The served engine a parameter group family belongs to, or null (docdb, oracle-ee-19...). */
export function engineOfFamily(family: string): string | null {
  const engine = SERVED_ENGINES.find(
    (name) => family.startsWith(name) && VERSION_START.test(family.slice(name.length)),
  );
  return engine ?? null;
}

/** An error the global handler maps to 404, for a describe call that answers no item. */
export function notFound(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 404 } });
}

export function chunk<Item>(items: readonly Item[], size: number): Item[][] {
  const chunks: Item[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}
