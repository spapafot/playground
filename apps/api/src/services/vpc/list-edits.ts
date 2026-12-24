import { z } from 'zod';

/**
 * What an edit adds to a list and what it removes. The pages send the difference instead of the
 * whole list, so an entry added elsewhere after the page opened stays.
 */
export interface ListEdit<Entry extends string = string> {
  add: Entry[];
  remove: string[];
}

export function listEditSchema<Entry extends string>(entrySchema: z.ZodType<Entry>) {
  return z.object({ add: z.array(entrySchema), remove: z.array(z.string()) });
}

function orUndefined<Entry>(entries: Entry[]): Entry[] | undefined {
  return entries.length > 0 ? entries : undefined;
}

/**
 * What is left to do for an edit: EC2 refuses to add an entry twice or to remove a missing one,
 * and takes no empty lists.
 */
export function pendingEdit<Entry extends string>(
  current: readonly string[],
  edit: ListEdit<Entry> | undefined,
): { add?: Entry[]; remove?: string[] } {
  return {
    add: orUndefined((edit?.add ?? []).filter((entry) => !current.includes(entry))),
    remove: orUndefined((edit?.remove ?? []).filter((entry) => current.includes(entry))),
  };
}

/** The list after the edit, for the calls that take the whole list. */
export function editedList(current: readonly string[], edit: ListEdit | undefined): string[] {
  const { add = [], remove = [] } = pendingEdit(current, edit);
  return [...current.filter((entry) => !remove.includes(entry)), ...add];
}
