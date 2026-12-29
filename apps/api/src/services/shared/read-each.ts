/** Enough to be quick, few enough for the emulator to answer other requests too. */
const CONCURRENT_CALLS = 10;

/** Runs `read` for every item, a few at a time, and keeps the order of the items. */
export async function readEach<Item, Result>(
  items: readonly Item[],
  read: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  for (let start = 0; start < items.length; start += CONCURRENT_CALLS) {
    results.push(...(await Promise.all(items.slice(start, start + CONCURRENT_CALLS).map(read))));
  }
  return results;
}
