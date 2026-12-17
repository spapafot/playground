import { useSearchParams } from 'react-router-dom';

import { TAB_PARAM } from '../s3-paths';

/** The open tab of a resource page, kept in "?tab=". The first tab has a plain URL. */
export function useTabParam(tabIds: readonly [string, ...string[]]) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_PARAM);
  const [defaultTab] = tabIds;
  const activeTabId = requestedTab && tabIds.includes(requestedTab) ? requestedTab : defaultTab;

  return {
    activeTabId,
    openTab: (tabId: string) => setSearchParams(tabId === defaultTab ? {} : { [TAB_PARAM]: tabId }),
  };
}
