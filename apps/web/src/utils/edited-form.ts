import { changedFields, isSameValue } from './changed-fields';

/** Fields that make sense only together, such as a switch and the value that it shows. */
type FieldGroups<Values> = readonly (readonly (keyof Values)[])[];

/**
 * The values of a form whose resource was changed elsewhere: those of `reopened`, the new state,
 * with what the user changed between `opened` and `current`. When the user changed one field of a
 * group, the others of the group stay as the user sees them too.
 */
export function reapplyFields<Values extends object>(
  opened: Values,
  current: Values,
  reopened: Values,
  groups: FieldGroups<Values> = [],
): Values {
  const edits = changedFields(opened, current);
  const values = { ...reopened, ...edits };
  for (const group of groups) {
    if (!group.some((field) => field in edits)) continue;
    for (const field of group) values[field] = current[field];
  }
  return values;
}

/**
 * The same for a list whose entries have an ID: an entry that the user added, changed or removed
 * stays so, and every other one is as in `reopened`.
 */
export function reapplyEntries<Entry extends object>(
  opened: readonly Entry[],
  current: readonly Entry[],
  reopened: readonly Entry[],
  idOf: (entry: Entry) => string,
  reapply: (opened: Entry, current: Entry, reopened: Entry) => Entry = reapplyFields,
): Entry[] {
  const [openedById, currentById, reopenedById] = [opened, current, reopened].map(
    (entries) => new Map(entries.map((entry) => [idOf(entry), entry])),
  ) as [Map<string, Entry>, Map<string, Entry>, Map<string, Entry>];

  const kept = reopened.flatMap((entry) => {
    const before = openedById.get(idOf(entry));
    const now = currentById.get(idOf(entry));
    if (!before) return [now ?? entry];
    return now ? [reapply(before, now, entry)] : [];
  });
  const added = current.filter((entry) => {
    const id = idOf(entry);
    return !reopenedById.has(id) && !isSameValue(entry, openedById.get(id));
  });
  return [...kept, ...added];
}

/**
 * The errors of a form without those about stored values that the user left alone: the resource
 * works with them, so they must not block another change. `sources` names the fields that an
 * error is about when it is not the field of the same name alone.
 */
export function errorsOfChanges<Errors extends object, Values extends object>(
  errors: Errors,
  values: Values,
  opened: Values | undefined,
  sources: Partial<Record<keyof Errors, readonly (keyof Values)[]>> = {},
): Errors {
  if (!opened) return errors;
  const edits = changedFields(opened, values);
  return Object.fromEntries(
    Object.entries(errors).filter(([name]) =>
      (sources[name as keyof Errors] ?? [name]).some((field) => field in edits),
    ),
  ) as Errors;
}
