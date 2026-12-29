import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { matchCountText } from '../../../utils/match-count';
import { selectedRows } from '../selected-rows';
import { formatDataSourceChunking, formatDataSourceParser } from './data-source-format';
import { DeleteDataSourceModal } from './DeleteDataSourceModal';
import {
  canSync,
  dataSourceStatus,
  formatDataSourceType,
  syncStatus,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useDataSources, useStartIngestionJob } from './knowledge-bases-queries';
import type { DataSourceWithSync } from './knowledge-bases-types';
import { SyncWarnings } from './SyncWarnings';

type MoreActionId = 'edit' | 'delete';

/** "Last sync status" and "Source link" are Playground's own, as is the refresh button. */
function columnDefinitions(
  knowledgeBaseId: string,
): TableProps.ColumnDefinition<DataSourceWithSync>[] {
  return [
    {
      id: 'name',
      header: 'Data source name',
      cell: (dataSource) => (
        <RouterLink href={knowledgeBasesPaths.dataSource(knowledgeBaseId, dataSource.id)}>
          {dataSource.name}
        </RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (dataSource) => {
        const status = dataSourceStatus(dataSource.status);
        return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
      },
    },
    { id: 'type', header: 'Data source type', cell: formatDataSourceType },
    {
      id: 'lastSyncTime',
      header: 'Last sync time',
      cell: (dataSource) => formatDateTime(dataSource.latestIngestionJob?.startedAt),
    },
    {
      id: 'lastSyncStatus',
      header: 'Last sync status',
      cell: (dataSource) => {
        if (!dataSource.latestIngestionJob) return EMPTY_VALUE;
        const status = syncStatus(dataSource.latestIngestionJob.status);
        return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
      },
    },
    {
      id: 'lastSyncWarnings',
      header: 'Last sync warnings',
      cell: (dataSource) =>
        dataSource.latestIngestionJob ? (
          <SyncWarnings reasons={dataSource.latestIngestionJob.failureReasons} />
        ) : (
          EMPTY_VALUE
        ),
    },
    { id: 'chunking', header: 'Text chunking strategy', cell: formatDataSourceChunking },
    { id: 'parsing', header: 'Parsing strategy', cell: formatDataSourceParser },
    { id: 'source', header: 'Source link', cell: (dataSource) => dataSource.s3Uri ?? EMPTY_VALUE },
  ];
}

/** The data sources of a Knowledge Base, on its page. */
export function DataSourcesTable({ knowledgeBaseId }: { knowledgeBaseId: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const {
    data: dataSources,
    error,
    isPending,
    isFetching,
    refetch,
  } = useDataSources(knowledgeBaseId);
  const startSync = useStartIngestionJob();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<DataSourceWithSync | null>(null);

  function openAddForm(): void {
    navigate(knowledgeBasesPaths.addDataSource(knowledgeBaseId));
  }

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(dataSources ?? [], {
      filtering: {
        fields: ['name', 's3Uri'],
        empty: (
          <EmptyState
            title="No data source"
            description="Add a data source to sync content into this Knowledge Base."
            action={<Button onClick={openAddForm}>Add</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No data source matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {},
      pagination: { pageSize },
      selection: { trackBy: 'id' },
    });
  const selected = selectedRows(dataSources, collectionProps.selectedItems, ({ id }) => id);
  const [first] = selected;
  // Both open for one data source only
  const single = selected.length === 1 && first?.status !== 'DELETING' ? first : undefined;
  const totalCount = dataSources?.length ?? 0;

  async function sync(dataSource: DataSourceWithSync): Promise<void> {
    try {
      await startSync.mutateAsync({ knowledgeBaseId, dataSourceId: dataSource.id });
      notify({ type: 'success', content: `Sync started for ${dataSource.name}.` });
    } catch (syncError) {
      reportError(syncError as ApiError, `Failed to start the sync of ${dataSource.name}`);
    }
  }

  function runMoreAction(actionId: MoreActionId): void {
    if (!single) return;
    if (actionId === 'delete') setDeleting(single);
    else navigate(knowledgeBasesPaths.editDataSource(knowledgeBaseId, single.id));
  }

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="data sources"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(knowledgeBaseId)}
        selectionType="multi"
        trackBy="id"
        loading={isPending}
        loadingText="Loading data sources"
        resizableColumns
        wrapLines
        ariaLabels={{
          selectionGroupLabel: 'Data source selection',
          allItemsSelectionLabel: () => 'Select all data sources',
          itemSelectionLabel: (_selection, dataSource) => `Select ${dataSource.name}`,
          tableLabel: 'Data source',
        }}
        header={
          <Header
            counter={selected.length > 0 ? `(${selected.length}/${totalCount})` : `(${totalCount})`}
            description="Data sources contain information returned when querying a KB."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh data sources"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <DoubleClickGuard>
                  <Button
                    iconName="refresh"
                    disabled={
                      selected.length === 0 ||
                      !selected.every((item) => canSync(item, item.latestIngestionJob))
                    }
                    loading={startSync.isPending}
                    onClick={() => selected.forEach((dataSource) => void sync(dataSource))}
                  >
                    Sync
                  </Button>
                </DoubleClickGuard>
                <Button onClick={openAddForm}>Add</Button>
                <ButtonDropdown
                  variant="icon"
                  ariaLabel="More data source actions"
                  items={[
                    { id: 'edit', text: 'Edit', disabled: !single },
                    { id: 'delete', text: 'Delete', disabled: !single },
                  ]}
                  onItemClick={({ detail }) => runMoreAction(detail.id as MoreActionId)}
                />
              </SpaceBetween>
            }
          >
            Data source
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find data source"
            filteringAriaLabel="Find data source"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="data sources"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deleting && (
        <DeleteDataSourceModal
          knowledgeBaseId={knowledgeBaseId}
          dataSource={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
