import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { LOG_GROUP_SEARCH_PARAM } from '../../cloudwatch-paths';
import type { TimeZoneMode } from '../logs-format';
import { createQueryTab, type QueryTab } from './insights-model';
import { QueryHistoryModal } from './QueryHistoryModal';
import { QueryTabPanel } from './QueryTabPanel';

import '../logs.css';

const DUPLICATE_TAB_ACTION = 'duplicate';
const CLOSE_TAB_ACTION = 'close';

/**
 * Log Analytics (capture 14): query tabs, each with the log group filter, the quick time
 * ranges, the query editor and Run. "View in Logs Insights" opens it with ?logGroup=<name>.
 */
export function LogsInsightsPage() {
  const [searchParams] = useSearchParams();
  const [tabs, setTabs] = useState<QueryTab[]>(() => [
    createQueryTab([], { logGroupNames: searchParams.getAll(LOG_GROUP_SEARCH_PARAM) }),
  ]);
  const [activeTabId, setActiveTabId] = useState(() => tabs[0]?.id ?? '');
  const [timeZone, setTimeZone] = useState<TimeZoneMode>('utc');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  function updateTab(tabId: string, changes: Partial<QueryTab>): void {
    setTabs((current) => current.map((tab) => (tab.id === tabId ? { ...tab, ...changes } : tab)));
  }

  /** A new tab with the default query, or a copy of the template's query and scope. */
  function addTab(template?: QueryTab): void {
    const tab = template
      ? createQueryTab(tabs, {
          queryText: template.queryText,
          logGroupNames: template.logGroupNames,
          rangeId: template.rangeId,
        })
      : createQueryTab(tabs);
    setTabs((current) => [...current, tab]);
    setActiveTabId(tab.id);
  }

  function closeTab(tabId: string): void {
    const index = tabs.findIndex((tab) => tab.id === tabId);
    const remaining = tabs.filter((tab) => tab.id !== tabId);
    if (remaining.length === 0) return;
    setTabs(remaining);
    if (activeTabId === tabId) {
      setActiveTabId((remaining[Math.max(0, index - 1)] ?? remaining[0])?.id ?? '');
    }
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={<Button onClick={() => setIsHistoryOpen(true)}>Query history</Button>}
        >
          Log Analytics
        </Header>
      }
    >
      <Tabs
        activeTabId={activeTabId}
        onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
        ariaLabel="Query tabs"
        i18nStrings={{
          scrollLeftAriaLabel: 'Scroll left',
          scrollRightAriaLabel: 'Scroll right',
          tabsWithActionsAriaRoleDescription: 'Query tabs with actions',
        }}
        actions={
          <Button
            variant="icon"
            iconName="add-plus"
            ariaLabel="New query tab"
            onClick={() => addTab()}
          />
        }
        tabs={tabs.map((tab) => ({
          id: tab.id,
          label: tab.title,
          contentRenderStrategy: 'lazy',
          action: (
            <ButtonDropdown
              variant="icon"
              ariaLabel={`Tab actions for ${tab.title}`}
              items={[
                { id: DUPLICATE_TAB_ACTION, text: 'Duplicate' },
                { id: CLOSE_TAB_ACTION, text: 'Close', disabled: tabs.length === 1 },
              ]}
              onItemClick={({ detail }) => {
                if (detail.id === DUPLICATE_TAB_ACTION) addTab(tab);
                if (detail.id === CLOSE_TAB_ACTION) closeTab(tab.id);
              }}
            />
          ),
          content: (
            <QueryTabPanel
              tab={tab}
              onChange={(changes) => updateTab(tab.id, changes)}
              timeZone={timeZone}
              onTimeZoneChange={setTimeZone}
            />
          ),
        }))}
      />
      {isHistoryOpen && (
        <QueryHistoryModal
          onDismiss={() => setIsHistoryOpen(false)}
          onLoad={(query) => updateTab(activeTabId, { ...query, queryId: null, runError: null })}
        />
      )}
    </ContentLayout>
  );
}
