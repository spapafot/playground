import { isDeepStrictEqual } from 'node:util';
import { changedSinceOpenedError } from '../shared/loaded-state.js';
import { type Edit, mergeEdit } from '../shared/merge-edit.js';

interface ChangeRules<Settings> {
  /** Fields that depend on each other. Every other field counts by itself. */
  groups?: readonly (keyof Settings)[][];
  /** Lists of which only the added and removed entries are applied. */
  lists?: readonly (keyof Settings)[];
}

/**
 * What the user changed, on top of a fresh read. Refused when somebody else changed the same
 * field, or one that it depends on. It compares exactly, because blanks count in the description
 * and in the value of a header.
 */
export function mergeChanges<Settings extends object>(
  subject: string,
  edit: Edit<Settings>,
  { groups = [], lists = [] }: ChangeRules<Settings> = {},
): Settings {
  const { current, edited, loaded } = edit;
  if (!loaded) return edited;
  const grouped = new Set([...groups.flat(), ...lists]);
  const single = (Object.keys(loaded) as (keyof Settings)[])
    .filter((field) => !grouped.has(field))
    .map((field) => [field]);
  const isInConflict = [...groups, ...single].some((fields) => {
    const [opened, now, wanted] = [loaded, current, edited].map((settings) =>
      fields.map((field) => settings[field]),
    );
    return (
      !isDeepStrictEqual(opened, wanted) &&
      !isDeepStrictEqual(opened, now) &&
      !isDeepStrictEqual(wanted, now)
    );
  });
  if (isInConflict) throw changedSinceOpenedError(subject);
  return mergeEdit(subject, edit, {
    lists: Object.fromEntries(lists.map((list) => [list, {}])) as Partial<
      Record<keyof Settings, object>
    >,
  });
}

/** Runs `write` for every field whose value isn't the one that CloudFront has. */
export function forChangedFields<Settings extends object>(
  before: Settings,
  after: Settings,
  write: { [Field in keyof Settings]?: () => void },
): void {
  for (const field of Object.keys(write) as (keyof Settings)[]) {
    if (!isDeepStrictEqual(before[field], after[field])) write[field]?.();
  }
}

/** A list as CloudFront takes it. An empty one has no items. */
export function toItemList<Item>(items: readonly Item[]): { Quantity: number; Items?: Item[] } {
  return items.length > 0 ? { Quantity: items.length, Items: [...items] } : { Quantity: 0 };
}
