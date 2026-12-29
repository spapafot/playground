import { useCallback, useState } from 'react';

interface Row {
  key: number;
}

/**
 * The rows that a form had at its last submit. Only they show their errors: a row that is added
 * later has none until the next submit.
 */
export function useSubmittedRows() {
  const [submittedKeys, setSubmittedKeys] = useState<ReadonlySet<number>>(new Set());
  const submitRows = useCallback(
    (rows: readonly Row[]) => setSubmittedKeys(new Set(rows.map(({ key }) => key))),
    [],
  );
  /** For a removed row: the next new row can get its key. */
  const forgetRow = useCallback(
    (key: number) =>
      setSubmittedKeys((current) => new Set([...current].filter((other) => other !== key))),
    [],
  );
  return { isSubmitted: ({ key }: Row) => submittedKeys.has(key), submitRows, forgetRow };
}
