/** The query parameter that keeps the open tab of a page. */
const TAB_SEARCH_PARAM = 'tab';

export function withTab(path: string, tab: string | undefined): string {
  return tab ? `${path}?${TAB_SEARCH_PARAM}=${tab}` : path;
}

/** The tab that the address names, or the first one. */
export function readTab<Tab extends string>(
  searchParams: URLSearchParams,
  tabs: readonly Tab[],
): Tab {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return tabs.find((candidate) => candidate === tab) ?? (tabs[0] as Tab);
}
