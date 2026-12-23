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
