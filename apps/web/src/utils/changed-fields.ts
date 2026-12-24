import { hashKey } from '@tanstack/react-query';

/** By content, so a list or an object that a form rebuilt without a change counts as the same. */
export function isSameValue(first: unknown, second: unknown): boolean {
  return first === second || hashKey([first]) === hashKey([second]);
}

/**
 * The fields that a form changed since it was opened with `loaded`. For settings that keep a field
 * that a request leaves out: a form that sends only these undoes nothing that was changed elsewhere
 * while it was open.
 */
export function changedFields<Fields extends object>(
  loaded: Fields,
  edited: Fields,
): Partial<Fields> {
  const keys = Object.keys(edited) as (keyof Fields)[];
  return Object.fromEntries(
    keys.filter((key) => !isSameValue(edited[key], loaded[key])).map((key) => [key, edited[key]]),
  ) as Partial<Fields>;
}
