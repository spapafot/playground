const SINGLE_SELECTION_COUNT = 1;

/** Header counter in the console style: "(5)", or "(1/5)" while a row is selected. */
export function formatSelectionCounter(totalCount: number, hasSelection: boolean): string {
  return hasSelection ? `(${SINGLE_SELECTION_COUNT}/${totalCount})` : `(${totalCount})`;
}
