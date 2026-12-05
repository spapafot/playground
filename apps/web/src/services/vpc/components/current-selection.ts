/**
 * The selected rows as they are now. The collection hook keeps the selected objects from when
 * they were picked (keepSelection), so after a refetch they are stale: an internet gateway
 * detached a moment ago would still read "attached". Used by the subnet, route table and
 * internet gateway lists for their Actions and split panels.
 */
export function currentSelection<Item>(
  selected: readonly Item[] | undefined,
  items: readonly Item[] | undefined,
  idOf: (item: Item) => string,
): Item[] {
  const freshById = new Map((items ?? []).map((item) => [idOf(item), item]));
  return (selected ?? []).map((item) => freshById.get(idOf(item)) ?? item);
}
