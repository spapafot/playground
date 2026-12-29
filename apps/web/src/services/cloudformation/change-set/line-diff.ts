/** One line of a comparison. The side without a line has null. */
export interface DiffRow {
  before: DiffLine | null;
  after: DiffLine | null;
}

export interface DiffLine {
  number: number;
  text: string;
  isChanged: boolean;
}

/** Above this many pairs of lines the comparison would keep the browser busy. */
const MAX_COMPARED_PAIRS = 4_000_000;

/** The lengths of the longest common lines from each pair of lines to the ends. */
function commonLengths(before: readonly string[], after: readonly string[]): Uint32Array[] {
  const lengths = Array.from(
    { length: before.length + 1 },
    () => new Uint32Array(after.length + 1),
  );
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      const below = lengths[row + 1];
      const current = lengths[row];
      if (!below || !current) continue;
      current[column] =
        before[row] === after[column]
          ? (below[column + 1] ?? 0) + 1
          : Math.max(below[column] ?? 0, current[column + 1] ?? 0);
    }
  }
  return lengths;
}

/** Puts removed and added lines of one place beside each other, as the console does. */
function pairChanges(removed: readonly DiffLine[], added: readonly DiffLine[]): DiffRow[] {
  return Array.from({ length: Math.max(removed.length, added.length) }, (_, index) => ({
    before: removed[index] ?? null,
    after: added[index] ?? null,
  }));
}

/** Compares two texts line by line, for a view with the old text left and the new one right. */
export function diffLines(beforeText: string, afterText: string): DiffRow[] {
  const before = beforeText ? beforeText.split('\n') : [];
  const after = afterText ? afterText.split('\n') : [];
  const isComparable = before.length * after.length <= MAX_COMPARED_PAIRS;
  const lengths = isComparable ? commonLengths(before, after) : [];
  const rows: DiffRow[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  let row = 0;
  let column = 0;

  while (row < before.length || column < after.length) {
    const beforeLine = before[row];
    const afterLine = after[column];
    if (isComparable && beforeLine !== undefined && beforeLine === afterLine) {
      rows.push(...pairChanges(removed, added), {
        before: { number: row + 1, text: beforeLine, isChanged: false },
        after: { number: column + 1, text: beforeLine, isChanged: false },
      });
      removed = [];
      added = [];
      row += 1;
      column += 1;
      continue;
    }
    const withoutBefore = lengths[row + 1]?.[column] ?? 0;
    const withoutAfter = lengths[row]?.[column + 1] ?? 0;
    if (beforeLine !== undefined && (afterLine === undefined || withoutBefore >= withoutAfter)) {
      removed.push({ number: row + 1, text: beforeLine, isChanged: true });
      row += 1;
    } else if (afterLine !== undefined) {
      added.push({ number: column + 1, text: afterLine, isChanged: true });
      column += 1;
    }
  }
  return [...rows, ...pairChanges(removed, added)];
}
