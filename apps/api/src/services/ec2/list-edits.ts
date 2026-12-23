/**
 * EC2 takes some lists only as a whole. This applies what the user changed, the difference between
 * the list that the page showed and the one it sends, to the list as it is now, so an entry that
 * was added or removed elsewhere since then stays that way.
 */
export function applyListEdit(
  current: readonly string[],
  loaded: readonly string[],
  desired: readonly string[],
): string[] {
  const removed = new Set(loaded.filter((entry) => !desired.includes(entry)));
  const added = desired.filter((entry) => !loaded.includes(entry));
  return [...new Set([...current.filter((entry) => !removed.has(entry)), ...added])];
}
