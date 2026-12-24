/**
 * The fields that a form changed. EC2 keeps an option that a request leaves out, so a dialog that
 * sends only these undoes nothing that was changed elsewhere while it was open.
 */
export function changedFields<Fields extends object>(
  loaded: Fields,
  edited: Fields,
): Partial<Fields> {
  const keys = Object.keys(edited) as (keyof Fields)[];
  return Object.fromEntries(
    keys.filter((key) => edited[key] !== loaded[key]).map((key) => [key, edited[key]]),
  ) as Partial<Fields>;
}
