import { useSearchParams } from 'react-router-dom';

import { TAB_SEARCH_PARAM } from '../iam-paths';

/**
 * The active tab of a detail page, kept in "?tab=" so links (and "Done" after a form) can open
 * a given tab. Unknown or missing values fall back to the first tab.
 */
export function useTabParam(
  tabIds: readonly string[],
): [activeTabId: string, setActiveTabId: (tabId: string) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTabId = searchParams.get(TAB_SEARCH_PARAM);
  const activeTabId =
    requestedTabId && tabIds.includes(requestedTabId) ? requestedTabId : (tabIds[0] ?? '');

  function setActiveTabId(tabId: string): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(TAB_SEARCH_PARAM, tabId);
        return next;
      },
      { replace: true },
    );
  }

  return [activeTabId, setActiveTabId];
}
