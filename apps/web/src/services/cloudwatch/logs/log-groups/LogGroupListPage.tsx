import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Checkbox from '@cloudscape-design/components/checkbox';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { useLogSettingsSummaries } from '../log-group/settings/log-settings-queries';
import { FIXED_RETENTION_REASON, hasFixedRetention } from '../logs-format';
import { useLogGroups } from '../logs-queries';
import type { LogGroupSummary } from '../logs-types';
import { DataSourcesTab } from './DataSourcesTab';
import { DeleteLogGroupsModal } from './DeleteLogGroupsModal';
import { EditRetentionModal } from './EditRetentionModal';
import { buildLogGroupColumns } from './log-group-columns';
import {
  countActiveFilters,
  LogGroupFiltersPanel,
  matchesFilters,
  NO_FILTERS,
} from './log-group-filters';
import { DEFAULT_LOG_GROUP_COLUMNS, LogGroupListPreferences } from './LogGroupListPreferences';
import { LogGroupsSummaryTab } from './LogGroupsSummaryTab';
import { matchCountText } from '../../../../utils/match-count';

import '../logs.css';

const RESOURCE_LABEL = 'log groups';
const EDIT_RETENTION_ACTION = 'edit-retention';
const DELETE_ACTION = 'delete';
/** The console shows 15 groups on one page, so the page holds more than the usual 10. */
const LOG_GROUPS_PAGE_SIZE = 50;

interface RetentionEdit {
  names: string[];
  initialRetentionInDays: number | null;
}

/** "(15)", or "(2/15)" while rows are selected. */
function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

export function LogGroupListPage() {
  const { data: logGroups, error, isPending, isFetching, refetch } = useLogGroups();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(LOG_GROUPS_PAGE_SIZE);
  const [columnDisplay, setColumnDisplay] = useState(DEFAULT_LOG_GROUP_COLUMNS);
  const [isExactMatch, setIsExactMatch] = useState(true);
  const [retentionEdit, setRetentionEdit] = useState<RetentionEdit | null>(null);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingGroups, setDeletingGroups] = useState<readonly LogGroupSummary[]>([]);
  const settingsSummaries = useLogSettingsSummaries();
  const settingsByName = useMemo(
    () => new Map((settingsSummaries.data ?? []).map((summary) => [summary.name, summary])),
    [settingsSummaries.data],
  );
  const [filters, setFilters] = useState(NO_FILTERS);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const activeFilterCount = countActiveFilters(filters);

  // Pattern search: a substring anywhere in the name, case-sensitive with "Exact match".
  function matchesLogGroup(group: LogGroupSummary, filteringText: string): boolean {
    if (!matchesFilters(group, filters, settingsByName)) return false;
    const searchText = filteringText.trim();
    if (isExactMatch) {
      return group.name.includes(searchText);
    }
    return group.name.toLowerCase().includes(searchText.toLowerCase());
  }

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(logGroups ?? [], {
      filtering: {
        filteringFunction: matchesLogGroup,
        empty: (
          <EmptyState
            title="No log groups"
            description="To get started, create a log group."
            action={
              <Button onClick={() => navigate(cloudwatchPaths.createLogGroup)}>
                Create log group
              </Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No log groups match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'name' },
    });

  // The selection keeps the rows as they were, so the groups are looked up in the current list
  const selectedNames = new Set(collectionProps.selectedItems?.map(({ name }) => name));
  const selectedGroups = (logGroups ?? []).filter(({ name }) => selectedNames.has(name));
  const hasSelection = selectedGroups.length > 0;
  const isRetentionFixed = selectedGroups.some(hasFixedRetention);

  function editRetentionOf(groups: ReadonlyArray<LogGroupSummary>): void {
    // Several groups may hold different periods; the dialog starts from the first one's.
    setRetentionEdit({
      names: groups.map((group) => group.name),
      initialRetentionInDays: groups[0]?.retentionInDays ?? null,
    });
  }

  const logGroupsTable = (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={buildLogGroupColumns(
          (group) => editRetentionOf([group]),
          settingsByName,
        )}
        columnDisplay={columnDisplay}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType="multi"
        trackBy="name"
        loading={isPending}
        loadingText="Loading log groups"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Log group selection',
          allItemsSelectionLabel: () =>
            hasSelection
              ? `${selectedGroups.length} log groups selected`
              : 'No log groups selected',
          itemSelectionLabel: ({ selectedItems }, group) =>
            selectedItems.includes(group)
              ? `${group.name} is selected`
              : `${group.name} is not selected`,
          tableLabel: 'Log groups',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={formatCounter(logGroups?.length ?? 0, selectedGroups.length)}
            description="By default, we only load up to 10,000 log groups."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={() => {
                    void refetch();
                    void settingsSummaries.refetch();
                  }}
                />
                <Button
                  iconName={isFiltersOpen ? 'caret-up-filled' : 'caret-down-filled'}
                  ariaExpanded={isFiltersOpen}
                  onClick={() => setIsFiltersOpen(!isFiltersOpen)}
                >
                  {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}
                </Button>
                <ButtonDropdown
                  items={[
                    {
                      id: EDIT_RETENTION_ACTION,
                      text: 'Edit retention setting(s)',
                      disabled: !hasSelection || isRetentionFixed,
                      disabledReason: isRetentionFixed ? FIXED_RETENTION_REASON : undefined,
                    },
                    { id: DELETE_ACTION, text: 'Delete log group(s)', disabled: !hasSelection },
                  ]}
                  onItemClick={({ detail }) => {
                    if (detail.id === EDIT_RETENTION_ACTION) editRetentionOf(selectedGroups);
                    if (detail.id === DELETE_ACTION) setDeletingGroups(selectedGroups);
                  }}
                >
                  Actions
                </ButtonDropdown>
                <Button
                  disabled={!hasSelection}
                  onClick={() =>
                    navigate(
                      cloudwatchPaths.logsInsightsFor(selectedGroups.map((group) => group.name)),
                    )
                  }
                >
                  View in Logs Insights
                </Button>
                <Button
                  disabled={!hasSelection}
                  onClick={() =>
                    navigate(
                      cloudwatchPaths.liveTailFor({
                        logGroupNames: selectedGroups.map((group) => group.name),
                      }),
                    )
                  }
                >
                  Start tailing
                </Button>
                <Button variant="primary" onClick={() => navigate(cloudwatchPaths.createLogGroup)}>
                  Create log group
                </Button>
              </SpaceBetween>
            }
          >
            Log groups
          </Header>
        }
        filter={
          <SpaceBetween size="s">
            <div className="lc-logs-filter-row">
              <div className="lc-logs-filter-input">
                <TextFilter
                  {...filterProps}
                  filteringPlaceholder="Filter log groups or try pattern search"
                  filteringAriaLabel="Filter log groups or try pattern search"
                  countText={matchCountText(filteredItemsCount)}
                />
              </div>
              <Checkbox
                checked={isExactMatch}
                onChange={({ detail }) => setIsExactMatch(detail.checked)}
              >
                Exact match
              </Checkbox>
            </div>
            {isFiltersOpen && <LogGroupFiltersPanel filters={filters} onChange={setFilters} />}
          </SpaceBetween>
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber} of all pages`,
            }}
          />
        }
        preferences={
          <LogGroupListPreferences
            pageSize={pageSize}
            columns={columnDisplay}
            onChange={(preferences) => {
              setPageSize(preferences.pageSize);
              setColumnDisplay(preferences.columns);
            }}
          />
        }
      />
    </SpaceBetween>
  );

  return (
    <SpaceBetween size="m">
      <Tabs
        ariaLabel="Log groups tabs"
        tabs={[
          { id: 'log-groups', label: 'Log groups', content: logGroupsTable },
          { id: 'data-sources', label: 'Data sources - new', content: <DataSourcesTab /> },
          {
            id: 'summary',
            label: 'Summary',
            content: (
              <LogGroupsSummaryTab logGroups={logGroups} settings={settingsSummaries.data} />
            ),
          },
        ]}
      />
      {retentionEdit && (
        <EditRetentionModal
          logGroupNames={retentionEdit.names}
          initialRetentionInDays={retentionEdit.initialRetentionInDays}
          onDismiss={() => setRetentionEdit(null)}
        />
      )}
      {deletingGroups.length > 0 && (
        <DeleteLogGroupsModal
          logGroupNames={deletingGroups.map((group) => group.name)}
          onDeleted={() => actions.setSelectedItems([])}
          onDismiss={() => setDeletingGroups([])}
        />
      )}
    </SpaceBetween>
  );
}
