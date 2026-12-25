import { changedFields } from '../../../utils/changed-fields';

/** Fields that make sense only together. `kind` decides which of the others count. */
export interface FormUnit<Values> {
  kind: keyof Values;
  fields: readonly (keyof Values)[];
}

/** How the alert names a stored value, for example "Discovery URL https://example.com". */
export type FieldTexts<Values> = { [Field in keyof Values]?: (stored: Values[Field]) => string };

export interface Rebased<Values> {
  values: Values;
  /** What was changed elsewhere and the next save replaces, as it is stored now. */
  replaced: string[];
}

function isEmpty(value: unknown): boolean {
  return value === '' || (Array.isArray(value) && value.length === 0);
}

/** "Allowed clients app-1, app-2", or "no Allowed clients". */
export function named(label: string) {
  return (value: string | readonly string[]): string => {
    if (isEmpty(value)) return `no ${label}`;
    return `${label} ${typeof value === 'string' ? value : value.join(', ')}`;
  };
}

/** For a text that is too long for an alert: "another tool schema". */
export function another(label: string) {
  return (value: unknown): string => `${isEmpty(value) ? 'no' : 'another'} ${label}`;
}

/**
 * The user's changes on top of a state that was changed elsewhere while the form was open, so the
 * next save puts back nothing that the user did not enter. A unit that was given another kind
 * elsewhere cannot hold the user's changes: the form then keeps all of its own unit.
 */
export function rebaseForm<Values extends object>(
  opened: Values,
  edited: Values,
  stored: Values,
  texts: FieldTexts<Values>,
  units: readonly FormUnit<Values>[] = [],
): Rebased<Values> {
  const edits = changedFields(opened, edited);
  const values = { ...stored, ...edits };
  const unnamed = new Set<keyof Values>();
  for (const { kind, fields } of units) {
    const unit = [kind, ...fields];
    if (edited[kind] === stored[kind] || !unit.some((field) => field in edits)) continue;
    for (const field of unit) values[field] = edited[field];
    // The other kind explains why these are empty
    fields.filter((field) => isEmpty(stored[field])).forEach((field) => unnamed.add(field));
  }
  const changedElsewhere = changedFields(opened, stored);
  const differing = changedFields(values, stored);
  const replaced = (Object.keys(texts) as (keyof Values)[])
    .filter((field) => field in changedElsewhere && field in differing && !unnamed.has(field))
    .map((field) => texts[field]?.(stored[field]) ?? '');
  return { values, replaced };
}
