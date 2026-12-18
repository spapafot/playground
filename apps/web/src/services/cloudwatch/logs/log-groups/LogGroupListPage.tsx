import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Checkbox from '@cloudscape-design/components/checkbox';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { TablePreferences } from '../../../../components/TablePreferences';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { ActionLink } from '../ActionLink';
import { DeletionProtectionStatus } from '../DeletionProtectionStatus';
import { formatLogClass, formatRetention } from '../logs-format';
import { useLogGroups } from '../logs-queries';
import type { LogGroupSummary } from '../logs-types';
import { DeleteLogGroupsModal } from './DeleteLogGroupsModal';
import { EditRetentionModal } from './EditRetentionModal';

import '../logs.css';

const RESOURCE_LABEL = 'log groups';
const EDIT_RETENTION_ACTION = 'edit-retention';
const DELETE_ACTION = 'delete';
/** The console shows 15 groups on one page, so the page holds more than the usual 10. */
const LOG_GROUPS_PAGE_SIZE = 50;
const NAME_COLUMN_WIDTH = 400;

interface RetentionEdit {
  names: string[];
  initialRetentionInDays: number | null;
}

/** Retention sorts by period, with "Never expire" after every finite period. */
function retentionSortValue(group: LogGroupSummary): number {
  return group.retentionInDays ?? Number.POSITIVE_INFINITY;
}

function buildColumns(
  onEditRetention: (group: LogGroupSummary) => void,
): TableProps.ColumnDefinition<LogGroupSummary>[] {
  return [
    {
      id: 'name',
      header: 'Log group',
      cell: (group) => (
        <RouterLink href={cloudwatchPaths.logGroup(group.name)}>{group.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
      width: NAME_COLUMN_WIDTH,
    },
    {
      id: 'logClass',
      header: 'Log class',
      cell: (group) => formatLogClass(group.logGroupClass),
      sortingField: 'logGroupClass',
    },
    {
      id: 'deletionProtection',
      header: 'Deletion protection',
      cell: (group) => <DeletionProtectionStatus enabled={group.deletionProtection} />,
    },
    {
      id: 'retention',
      header: 'Retention',
      cell: (group) => (
        <ActionLink
          ariaLabel={`Edit retention setting of ${group.name}`}
          onClick={() => onEditRetention(group)}
        >
          {formatRetention(group.retentionInDays)}
        </ActionLink>
      ),
      sortingComparator: (first, second) => retentionSortValue(first) - retentionSortValue(second),
    },
    {
      id: 'metricFilters',
      header: 'Metric filters',
      cell: (group) => group.metricFilterCount,
      sortingField: 'metricFilterCount',
    },
  ];
}

/** "(15)", or "(2/15)" while rows are selected. */
function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

export function LogGroupListPage() {
  const { data: logGroups, error, isPending, isFetching, refetch } = useLogGroups();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(LOG_GROUPS_PAGE_SIZE);
  const [isExactMatch, setIsExactMatch] = useState(true);
  const [retentionEdit, setRetentionEdit] = useState<RetentionEdit | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // Pattern search: a substring anywhere in the name, case-sensitive with "Exact match".
  function matchesLogGroup(group: LogGroupSummary, filteringText: string): boolean {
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

  const selectedGroups = collectionProps.selectedItems ?? [];
  const hasSelection = selectedGroups.length > 0;

  function editRetentionOf(groups: ReadonlyArray<LogGroupSummary>): void {
    // Several groups may hold different periods; the dialog starts from the first one's.
    setRetentionEdit({
      names: groups.map((group) => group.name),
      initialRetentionInDays: groups[0]?.retentionInDays ?? null,
    });
  }

  return (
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
        columnDefinitions={buildColumns((group) => editRetentionOf([group]))}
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
                  onClick={() => void refetch()}
                />
                <ButtonDropdown
                  items={[
                    {
                      id: EDIT_RETENTION_ACTION,
                      text: 'Edit retention setting(s)',
                      disabled: !hasSelection,
                    },
                    { id: DELETE_ACTION, text: 'Delete log group(s)', disabled: !hasSelection },
                  ]}
                  onItemClick={({ detail }) => {
                    if (detail.id === EDIT_RETENTION_ACTION) editRetentionOf(selectedGroups);
                    if (detail.id === DELETE_ACTION) setIsDeleteModalOpen(true);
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
          <div className="lc-logs-filter-row">
            <div className="lc-logs-filter-input">
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Filter log groups or try pattern search"
                filteringAriaLabel="Filter log groups or try pattern search"
                countText={`${filteredItemsCount ?? 0} matches`}
              />
            </div>
            <Checkbox
              checked={isExactMatch}
              onChange={({ detail }) => setIsExactMatch(detail.checked)}
            >
              Exact match
            </Checkbox>
          </div>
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
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {retentionEdit && (
        <EditRetentionModal
          logGroupNames={retentionEdit.names}
          initialRetentionInDays={retentionEdit.initialRetentionInDays}
          onDismiss={() => setRetentionEdit(null)}
        />
      )}
      {isDeleteModalOpen && hasSelection && (
        <DeleteLogGroupsModal
          logGroupNames={selectedGroups.map((group) => group.name)}
          onDeleted={() => actions.setSelectedItems([])}
          onDismiss={() => setIsDeleteModalOpen(false)}
        />
      )}
    </SpaceBetween>
  );
}
