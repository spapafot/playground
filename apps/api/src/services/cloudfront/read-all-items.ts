/** One page of a list, as CloudFront answers it. */
export interface ItemPage<Item> {
  Items?: readonly Item[];
  /** Missing or empty on the last page. */
  NextMarker?: string;
}

/** The items of every page. The SDK has paginators only for some lists of CloudFront. */
export async function readAllItems<Item>(
  readPage: (marker: string | undefined) => Promise<ItemPage<Item> | undefined>,
): Promise<Item[]> {
  const items: Item[] = [];
  let marker: string | undefined;
  do {
    const page = await readPage(marker);
    items.push(...(page?.Items ?? []));
    marker = page?.NextMarker || undefined;
  } while (marker);
  return items;
}
