// A safety stop: the emulator never pages this far, but a token loop must not spin forever
const MAX_PAGES = 100;

interface Page<Item> {
  items: Item[] | undefined;
  nextPageToken: string | undefined;
}

/** Reads every page of a Lightsail Get* list that pages with pageToken / nextPageToken. */
export async function collectPages<Item>(
  fetchPage: (pageToken: string | undefined) => Promise<Page<Item>>,
): Promise<Item[]> {
  const items: Item[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchPage(pageToken);
    items.push(...(result.items ?? []));
    pageToken = result.nextPageToken;
    if (!pageToken) break;
  }
  return items;
}
