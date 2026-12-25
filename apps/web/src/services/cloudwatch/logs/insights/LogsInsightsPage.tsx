import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { isSameValue } from '../../../../utils/changed-fields';
import { LOG_GROUP_SEARCH_PARAM } from '../../cloudwatch-paths';
import type { TimeZoneMode } from '../logs-format';
import {
  applyTabChanges,
  createQueryTab,
  type QueryTab,
  type QueryTabChanges,
  type QueryTabKind,
} from './insights-model';
import { lookupCommand, withLookupCommand } from './lookup-table-csv';
import type { LookupTableSummary } from './lookup-tables-api';
import { useDeleteLookupTable } from './lookup-tables-queries';
import { LookupTableFormModal } from './LookupTableFormModal';
import { LookupTableModal } from './LookupTableModal';
import { LookupTablesModal } from './LookupTablesModal';
import { QueryHistoryModal } from './QueryHistoryModal';
import { QueryTabPanel } from './QueryTabPanel';
import type { SavedQuery } from './saved-queries-api';
import { useDeleteSavedQuery } from './saved-queries-queries';
import { SavedQueriesModal } from './SavedQueriesModal';
import { SaveQueryModal } from './SaveQueryModal';
import { TopNTabPanel } from './TopNTabPanel';

import '../logs.css';

const DUPLICATE_TAB_ACTION = 'duplicate';
const CLOSE_TAB_ACTION = 'close';
const NEW_TAB_ITEMS: { id: QueryTabKind; text: string }[] = [
  { id: 'query', text: 'Query' },
  { id: 'top-n', text: 'Top N' },
];

type OpenModal =
  | { kind: 'history' }
  | { kind: 'saved-queries' }
  | { kind: 'save' }
  | { kind: 'delete-saved-query'; savedQuery: SavedQuery }
  | { kind: 'lookup-tables' }
  | { kind: 'view-lookup-table'; name: string }
  | { kind: 'save-lookup-table'; name: string | null }
  | { kind: 'delete-lookup-table'; name: string }
  | null;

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
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const deleteSavedQuery = useDeleteSavedQuery();
  const deleteLookupTable = useDeleteLookupTable();
  const activeTab = tabs.find((tab) => tab.id === activeTabId);

  function updateTab(tabId: string, changes: QueryTabChanges): void {
    const now = Date.now();
    setTabs((current) =>
      current.map((tab) => (tab.id === tabId ? applyTabChanges(tab, changes, now) : tab)),
    );
  }

  /** A new tab of the kind with its defaults, or a copy of the template's settings and scope. */
  function addTab(kind: QueryTabKind, template?: QueryTab): void {
    const tab = template
      ? createQueryTab(tabs, {
          kind: template.kind,
          queryText: template.queryText,
          topN: template.topN,
          logGroupNames: template.logGroupNames,
          rangeId: template.rangeId,
          customRange: template.customRange,
          logClass: template.logClass,
        })
      : createQueryTab(tabs, { kind });
    setTabs((current) => [...current, tab]);
    setActiveTabId(tab.id);
  }

  /**
   * Puts a query into the open query tab. From a Top N tab it opens a new query tab instead,
   * since a Top N tab has no editor.
   */
  function openInQueryTab(changes: QueryTabChanges): void {
    if (activeTab?.kind === 'query') {
      updateTab(activeTab.id, { ...changes, queryId: null, runError: null });
      return;
    }
    const tab = applyTabChanges(createQueryTab(tabs), changes, Date.now());
    setTabs((current) => [...current, tab]);
    setActiveTabId(tab.id);
  }

  /** Puts a saved query into the open tab, which takes its name. */
  function openSavedQuery({ id, name, queryString, logGroupNames }: SavedQuery): void {
    openInQueryTab({
      title: name,
      queryText: queryString,
      logGroupNames,
      savedQuery: { id, name, queryString, logGroupNames },
    });
  }

  function addLookupToQuery(table: LookupTableSummary): void {
    const command = lookupCommand(table.name, table.fields);
    const queryText = activeTab?.kind === 'query' ? activeTab.queryText : '';
    openInQueryTab({ queryText: withLookupCommand(queryText, command) });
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
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setOpenModal({ kind: 'saved-queries' })}>Saved queries</Button>
              <Button onClick={() => setOpenModal({ kind: 'history' })}>Query history</Button>
              <Button onClick={() => setOpenModal({ kind: 'lookup-tables' })}>Lookup tables</Button>
            </SpaceBetween>
          }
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
          <ButtonDropdown
            variant="icon"
            iconName="add-plus"
            ariaLabel="New tab"
            items={NEW_TAB_ITEMS}
            onItemClick={({ detail }) => addTab(detail.id === 'top-n' ? 'top-n' : 'query')}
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
                if (detail.id === DUPLICATE_TAB_ACTION) addTab(tab.kind, tab);
                if (detail.id === CLOSE_TAB_ACTION) closeTab(tab.id);
              }}
            />
          ),
          content:
            tab.kind === 'top-n' ? (
              <TopNTabPanel
                tab={tab}
                onChange={(changes) => updateTab(tab.id, changes)}
                timeZone={timeZone}
                onTimeZoneChange={setTimeZone}
                onOpenQuery={(queryText) =>
                  openInQueryTab({ queryText, logGroupNames: tab.logGroupNames })
                }
              />
            ) : (
              <QueryTabPanel
                tab={tab}
                onChange={(changes) => updateTab(tab.id, changes)}
                timeZone={timeZone}
                onTimeZoneChange={setTimeZone}
                onSave={() => setOpenModal({ kind: 'save' })}
              />
            ),
        }))}
      />
      {openModal?.kind === 'history' && (
        <QueryHistoryModal
          onDismiss={() => setOpenModal(null)}
          onLoad={(query) => openInQueryTab(query)}
        />
      )}
      {openModal?.kind === 'saved-queries' && (
        <SavedQueriesModal
          onDismiss={() => setOpenModal(null)}
          onOpen={openSavedQuery}
          onDelete={(savedQuery) => setOpenModal({ kind: 'delete-saved-query', savedQuery })}
        />
      )}
      {openModal?.kind === 'save' && activeTab && (
        <SaveQueryModal
          queryText={activeTab.queryText}
          logGroupNames={activeTab.logGroupNames}
          savedQuery={activeTab.savedQuery}
          onSaved={(savedQuery) => updateTab(activeTab.id, { savedQuery, title: savedQuery.name })}
          onChangedElsewhere={(stored) =>
            updateTab(activeTab.id, {
              savedQuery: stored,
              title: stored.name,
              logGroupNames: isSameValue(
                activeTab.logGroupNames,
                activeTab.savedQuery?.logGroupNames,
              )
                ? stored.logGroupNames
                : activeTab.logGroupNames,
            })
          }
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete-saved-query' && (
        <DeleteResourceModal
          resourceType="saved query"
          name={openModal.savedQuery.name}
          deletion={deleteSavedQuery}
          variables={openModal.savedQuery.id}
          onDeleted={() => {
            const deletedId = openModal.savedQuery.id;
            // Tabs opened from the deleted query keep their text but no longer update it
            setTabs((current) =>
              current.map((tab) =>
                tab.savedQuery?.id === deletedId ? { ...tab, savedQuery: null } : tab,
              ),
            );
          }}
          onDismiss={() => setOpenModal({ kind: 'saved-queries' })}
        />
      )}
      {openModal?.kind === 'lookup-tables' && (
        <LookupTablesModal
          onView={(name) => setOpenModal({ kind: 'view-lookup-table', name })}
          onCreate={() => setOpenModal({ kind: 'save-lookup-table', name: null })}
          onEdit={(name) => setOpenModal({ kind: 'save-lookup-table', name })}
          onDelete={(name) => setOpenModal({ kind: 'delete-lookup-table', name })}
          onAddToQuery={addLookupToQuery}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'view-lookup-table' && (
        <LookupTableModal
          name={openModal.name}
          onEdit={() => setOpenModal({ kind: 'save-lookup-table', name: openModal.name })}
          onDismiss={() => setOpenModal({ kind: 'lookup-tables' })}
        />
      )}
      {openModal?.kind === 'save-lookup-table' && (
        <LookupTableFormModal
          name={openModal.name}
          onSaved={(name) => setOpenModal({ kind: 'view-lookup-table', name })}
          onDismiss={() => setOpenModal({ kind: 'lookup-tables' })}
        />
      )}
      {openModal?.kind === 'delete-lookup-table' && (
        <DeleteResourceModal
          resourceType="lookup table"
          name={openModal.name}
          deletion={deleteLookupTable}
          variables={openModal.name}
          onDismiss={() => setOpenModal({ kind: 'lookup-tables' })}
        >
          Queries that use the table in a lookup command fail until a table with this name exists
          again.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
