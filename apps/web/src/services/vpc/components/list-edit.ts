import { UNCHANGED, type Unchanged } from './changed-values';

/** Mirrors ListEdit of the API. */
export interface ListEdit {
  add: string[];
  remove: string[];
}

/**
 * What the user changed in a list. The API gets this instead of the whole list, so an entry that
 * was added elsewhere after the page opened stays.
 */
export function toListEdit(previous: readonly string[], wanted: readonly string[]): ListEdit {
  return {
    add: wanted.filter((entry) => !previous.includes(entry)),
    remove: previous.filter((entry) => !wanted.includes(entry)),
  };
}

/** Whether the lists have the same entries; their order has no meaning. */
export function hasSameEntries(previous: readonly string[], wanted: readonly string[]): boolean {
  const { add, remove } = toListEdit(previous, wanted);
  return add.length === 0 && remove.length === 0;
}

/** What the user changed in a list, or UNCHANGED, so that a form sends no empty edit. */
export function toListEditInput<Input>(
  previous: readonly string[],
  wanted: readonly string[],
  toInput: (edit: ListEdit) => Input,
): Input | Unchanged {
  return hasSameEntries(previous, wanted) ? UNCHANGED : toInput(toListEdit(previous, wanted));
}
