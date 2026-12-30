/**
 * The names of a list that was changed elsewhere: those of `reopened`, without the ones that the
 * user removed and with those that the user added.
 */
export function reapplyNames(
  opened: readonly string[],
  current: readonly string[],
  reopened: readonly string[],
): string[] {
  const kept = reopened.filter((name) => current.includes(name) || !opened.includes(name));
  const added = current.filter((name) => !opened.includes(name) && !reopened.includes(name));
  return [...kept, ...added];
}
