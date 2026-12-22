import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useSearchParams } from 'react-router-dom';

import { VPC_SEARCH_PARAMS } from '../vpc-paths';

interface DetailTabsProps {
  ariaLabel: string;
  /** The first tab is the default, which the URL leaves out. */
  tabs: ReadonlyArray<TabsProps.Tab>;
}

/** The tabs of a details page, kept in ?tab= so a tab can be linked and survives a reload. */
export function DetailTabs({ ariaLabel, tabs }: DetailTabsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(VPC_SEARCH_PARAMS.tab);
  const activeTab = tabs.find((tab) => tab.id === requestedTab) ?? tabs[0];

  function selectTab(tabId: string): void {
    const next = new URLSearchParams(searchParams);
    if (tabId === tabs[0]?.id) next.delete(VPC_SEARCH_PARAMS.tab);
    else next.set(VPC_SEARCH_PARAMS.tab, tabId);
    setSearchParams(next, { replace: true });
  }

  return (
    <Tabs
      ariaLabel={ariaLabel}
      activeTabId={activeTab?.id}
      onChange={({ detail }) => selectTab(detail.activeTabId)}
      tabs={[...tabs]}
    />
  );
}
