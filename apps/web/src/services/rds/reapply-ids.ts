/**
 * A list of IDs in a form whose resource was changed elsewhere: the new list, with the entries that
 * the user added and without those that the user removed. Each entry stands for itself.
 */
export function reapplyIds(
  opened: readonly string[],
  current: readonly string[],
  reopened: readonly string[],
): string[] {
  const isRemoved = (id: string) => opened.includes(id) && !current.includes(id);
  const added = current.filter((id) => !opened.includes(id) && !reopened.includes(id));
  return [...reopened.filter((id) => !isRemoved(id)), ...added];
}
