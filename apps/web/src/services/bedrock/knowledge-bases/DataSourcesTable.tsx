import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { formatSelectionCounter } from '../../../utils/table-text';
import { DeleteDataSourceModal } from './DeleteDataSourceModal';
import { canSync, dataSourceStatus, syncStatus } from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useDataSources, useStartIngestionJob } from './knowledge-bases-queries';
import type { DataSourceWithSync } from './knowledge-bases-types';
import { SyncWarnings } from './SyncWarnings';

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
    { id: 'source', header: 'Source link', cell: (dataSource) => dataSource.s3Uri ?? EMPTY_VALUE },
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
  ];
}

/** The Knowledge Base page's data sources, built without a capture. */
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
  const [deleting, setDeleting] = useState<DataSourceWithSync | null>(null);

  function openAddForm(): void {
    navigate(knowledgeBasesPaths.addDataSource(knowledgeBaseId));
  }

  const { items, actions, collectionProps } = useCollection(dataSources ?? [], {
    filtering: {
      empty: (
        <EmptyState
          title="No data source"
          description="Add a data source to sync content into this Knowledge Base."
          action={<Button onClick={openAddForm}>Add</Button>}
        />
      ),
    },
    selection: { trackBy: 'id' },
  });
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  // The row objects change on every refetch, so the selection is looked up by id
  const selected = dataSources?.find((dataSource) => dataSource.id === selectedId);

  function sync(dataSource: DataSourceWithSync): void {
    startSync.mutate(
      { knowledgeBaseId, dataSourceId: dataSource.id },
      {
        onSuccess: () =>
          notify({ type: 'success', content: `Sync started for ${dataSource.name}.` }),
        onError: (syncError) => reportError(syncError, 'Failed to start the sync'),
      },
    );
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
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading data sources"
        resizableColumns
        wrapLines
        ariaLabels={{
          selectionGroupLabel: 'Data source selection',
          itemSelectionLabel: (_selection, dataSource) => `Select ${dataSource.name}`,
          tableLabel: 'Data source',
        }}
        header={
          <Header
            counter={formatSelectionCounter(dataSources?.length ?? 0, selected !== undefined)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh data sources"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selected || selected.status === 'DELETING'}
                  onClick={() => setDeleting(selected ?? null)}
                >
                  Delete
                </Button>
                <Button
                  disabled={!selected || selected.status === 'DELETING'}
                  onClick={() =>
                    selected &&
                    navigate(knowledgeBasesPaths.editDataSource(knowledgeBaseId, selected.id))
                  }
                >
                  Edit
                </Button>
                <DoubleClickGuard>
                  <Button
                    disabled={!selected || !canSync(selected, selected.latestIngestionJob)}
                    loading={startSync.isPending}
                    onClick={() => selected && sync(selected)}
                  >
                    Sync
                  </Button>
                </DoubleClickGuard>
                <Button variant="primary" onClick={openAddForm}>
                  Add
                </Button>
              </SpaceBetween>
            }
          >
            Data source
          </Header>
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
