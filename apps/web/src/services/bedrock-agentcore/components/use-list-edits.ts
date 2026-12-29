import { useState } from 'react';

export interface ListEntry<Value> {
  key: string;
  value: Value;
}

/** The new value of an entry by its key, or null for one that was removed. */
type ListEdits<Value> = ReadonlyMap<string, Value | null>;

/** The key comes from the value: a list that was read again has other objects. */
function withKeys<Value>(list: readonly Value[]): ListEntry<Value>[] {
  const counts = new Map<string, number>();
  return list.map((value) => {
    const text = JSON.stringify(value);
    const count = (counts.get(text) ?? 0) + 1;
    counts.set(text, count);
    return { key: `${text}#${count}`, value };
  });
}

/**
 * The list with the edits on top. An entry that was edited here and is gone from the list counts as
 * a new one, so what the user typed is never lost.
 */
export function applyListEdits<Value extends object>(
  list: readonly Value[],
  edits: ListEdits<Value>,
): ListEntry<Value>[] {
  const stored = withKeys(list);
  const storedKeys = new Set(stored.map(({ key }) => key));
  const merged: [string, Value | null][] = [
    ...stored.map(({ key, value }): [string, Value | null] => {
      const edit = edits.get(key);
      return [key, edit === undefined ? value : edit];
    }),
    ...[...edits].filter(([key]) => !storedKeys.has(key)),
  ];
  return merged.flatMap(([key, value]) => (value === null ? [] : [{ key, value }]));
}

/**
 * What a side panel changes in a list of the form. It keeps only the changes, because the form can
 * read the list again while the panel is open, for example after a refused save.
 */
export function useListEdits<Value extends object>(list: readonly Value[]) {
  const [edits, setEdits] = useState<ListEdits<Value>>(new Map());
  const entries = applyListEdits(list, edits);
  const edit = (key: string, value: Value | null) =>
    setEdits((current) => new Map(current).set(key, value));
  return {
    entries,
    values: entries.map(({ value }) => value),
    // Edits are never dropped, so their number makes a key that is new
    add: (value: Value) =>
      setEdits((current) => new Map(current).set(`new-${current.size}`, value)),
    change: (key: string, value: Value) => edit(key, value),
    remove: (key: string) => edit(key, null),
  };
}
