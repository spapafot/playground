/**
 * The selected row as the latest list has it, or undefined once it is gone. The selection itself
 * keeps the row as it was when it was clicked.
 */
export function findSelectedRow<Row>(
  rows: readonly Row[] | undefined,
  selectedItems: readonly Row[] | undefined,
  key: keyof Row,
): Row | undefined {
  const selected = selectedItems?.[0];
  return selected && rows?.find((row) => row[key] === selected[key]);
}
