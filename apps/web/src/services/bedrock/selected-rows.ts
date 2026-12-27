/**
 * The selected rows as the list holds them now. A table keeps a selected row as it was when it was
 * selected, and a refresh may have changed it, such as its status, or lost it.
 */
export function selectedRows<Row>(
  rows: readonly Row[] | undefined,
  selection: readonly Row[] | undefined,
  idOf: (row: Row) => string,
): Row[] {
  const selectedIds = new Set((selection ?? []).map(idOf));
  return (rows ?? []).filter((row) => selectedIds.has(idOf(row)));
}
