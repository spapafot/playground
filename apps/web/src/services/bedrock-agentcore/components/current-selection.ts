/**
 * The selected rows as the list has them now. A collection holds on to the row objects that were
 * selected before a refresh, so an action could work on an old status, or on a row that is gone.
 */
export function currentSelection<Row>(
  rows: readonly Row[] | undefined,
  selectedRows: readonly Row[] | undefined,
  keyOf: (row: Row) => string,
): Row[] {
  const selectedKeys = new Set(selectedRows?.map(keyOf));
  return rows?.filter((row) => selectedKeys.has(keyOf(row))) ?? [];
}
