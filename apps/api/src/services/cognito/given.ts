/**
 * Without the members that are undefined. A save merges what the request gives into the current
 * settings, and an undefined member would clear a setting that the request says nothing about.
 */
export function given<Members extends object>(members: Members): Partial<Members> {
  return Object.fromEntries(
    Object.entries(members).filter(([, value]) => value !== undefined),
  ) as Partial<Members>;
}
