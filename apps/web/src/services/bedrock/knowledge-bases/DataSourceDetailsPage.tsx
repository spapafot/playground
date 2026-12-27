import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { formatSelectionCounter } from '../../../utils/table-text';
import { DeleteDataSourceModal } from './DeleteDataSourceModal';
import { EmptySyncsAlert } from './EmptySyncsAlert';
import {
  canStopSync,
  canSync,
  dataSourceStatus,
  formatDataDeletionPolicy,
  formatDataSourceType,
  hasSyncs,
  MANAGED_CONNECTOR_TYPE,
  syncStatus,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import {
  useDataSource,
  useIngestionJobs,
  useKnowledgeBase,
  useStartIngestionJob,
  useStopIngestionJob,
} from './knowledge-bases-queries';
import type { DataSource, IngestionJob, IngestionJobStatistics } from './knowledge-bases-types';
import { DocumentsTable } from './documents/DocumentsTable';
import { toEmptySync, toSyncFailure } from './sync-failures';
import { SyncFailuresAlert } from './SyncFailuresAlert';
import { SyncWarnings } from './SyncWarnings';
import { isMissingResource } from '../bedrock-errors';
import { useModelName } from '../components/use-model-name';
import { formatChunking } from './vector/chunking-form';
import { formatParser } from './vector/data-source-form';

function statisticColumn(
  id: string,
  header: string,
  read: (statistics: IngestionJobStatistics) => number,
): TableProps.ColumnDefinition<IngestionJob> {
  return {
    id,
    header,
    cell: (job) => (job.statistics ? read(job.statistics) : EMPTY_VALUE),
  };
}

const SYNC_COLUMNS: TableProps.ColumnDefinition<IngestionJob>[] = [
  { id: 'id', header: 'Sync ID', cell: (job) => job.id, isRowHeader: true },
  {
    id: 'status',
    header: 'Status',
    cell: (job) => {
      const status = syncStatus(job.status);
      return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
    },
  },
  { id: 'startedAt', header: 'Start time', cell: (job) => formatDateTime(job.startedAt) },
  { id: 'updatedAt', header: 'Last updated time', cell: (job) => formatDateTime(job.updatedAt) },
  statisticColumn('scanned', 'Source files', (statistics) => statistics.documentsScanned),
  statisticColumn(
    'metadataScanned',
    'Metadata files',
    (statistics) => statistics.metadataDocumentsScanned,
  ),
  statisticColumn('added', 'Added', (statistics) => statistics.newDocumentsIndexed),
  statisticColumn('modified', 'Modified', (statistics) => statistics.modifiedDocumentsIndexed),
  statisticColumn('deleted', 'Deleted', (statistics) => statistics.documentsDeleted),
  statisticColumn('failed', 'Failed', (statistics) => statistics.documentsFailed),
  {
    id: 'warnings',
    header: 'Warnings',
    cell: (job) => <SyncWarnings reasons={job.failureReasons} />,
  },
];

interface SyncHistoryProps {
  knowledgeBaseId: string;
  dataSourceId: string;
}

function SyncHistory({ knowledgeBaseId, dataSourceId }: SyncHistoryProps) {
  const reportError = useReportError();
  const { notify } = useNotifications();
  const {
    data: jobs,
    error,
    isPending,
    isFetching,
    refetch,
  } = useIngestionJobs(knowledgeBaseId, dataSourceId);
  const stopSync = useStopIngestionJob();
  const { items, collectionProps, paginationProps } = useCollection(jobs ?? [], {
    filtering: {
      empty: (
        <EmptyState
          title="No sync history"
          description="Sync the data source to ingest its content."
        />
      ),
    },
    pagination: { pageSize: DEFAULT_PAGE_SIZE },
    selection: { trackBy: 'id' },
  });
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  const selected = jobs?.find((job) => job.id === selectedId);

  function stop(job: IngestionJob): void {
    stopSync.mutate(
      { knowledgeBaseId, dataSourceId, ingestionJobId: job.id },
      {
        onSuccess: () => notify({ type: 'success', content: `Stopping sync ${job.id}.` }),
        onError: (stopError) => reportError(stopError, 'Failed to stop the sync'),
      },
    );
  }

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="sync history"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={SYNC_COLUMNS}
      selectionType="single"
      trackBy="id"
      loading={isPending}
      loadingText="Loading sync history"
      resizableColumns
      ariaLabels={{
        selectionGroupLabel: 'Sync selection',
        itemSelectionLabel: (_selection, job) => `Select sync ${job.id}`,
        tableLabel: 'Sync history',
      }}
      header={
        <Header
          counter={formatSelectionCounter(jobs?.length ?? 0, selected !== undefined)}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh sync history"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              <DoubleClickGuard>
                <Button
                  disabled={!selected || !canStopSync(selected)}
                  loading={stopSync.isPending}
                  onClick={() => selected && stop(selected)}
                >
                  Stop
                </Button>
              </DoubleClickGuard>
            </SpaceBetween>
          }
        >
          Sync history
        </Header>
      }
      pagination={<Pagination {...paginationProps} />}
    />
  );
}

/** A managed connector parses and chunks on its own, so it has none of these. */
function ingestionItems(
  { type, chunking, parsing, kmsKeyArn }: DataSource,
  modelName: (modelIdentifier: string) => string,
) {
  if (type === MANAGED_CONNECTOR_TYPE) return [];
  const parser = formatParser(parsing?.strategy);
  return [
    { label: 'Chunking strategy', value: formatChunking(chunking) },
    {
      label: 'Parsing strategy',
      value:
        parsing?.strategy === 'BEDROCK_FOUNDATION_MODEL'
          ? `${parser} (${modelName(parsing.modelArn)})`
          : parser,
    },
    ...(parsing?.strategy === 'BEDROCK_FOUNDATION_MODEL' && parsing.prompt
      ? [{ label: 'Instructions for the parser', value: parsing.prompt }]
      : []),
    {
      label: 'KMS key for transient data storage',
      value: kmsKeyArn ? <CopyableValue value={kmsKeyArn} label="KMS key ARN" /> : EMPTY_VALUE,
    },
  ];
}

function DataSourceOverview({
  dataSource,
  knowledgeBaseName,
}: {
  dataSource: DataSource;
  knowledgeBaseName: string;
}) {
  const status = dataSourceStatus(dataSource.status);
  const modelName = useModelName();
  return (
    <Container header={<Header variant="h2">Data source overview</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Data source name', value: dataSource.name },
          {
            label: 'Data source ID',
            value: <CopyableValue label="Data source ID" value={dataSource.id} />,
          },
          {
            label: 'Status',
            value: <StatusIndicator type={status.type}>{status.label}</StatusIndicator>,
          },
          {
            label: 'Knowledge Base',
            value: (
              <RouterLink href={knowledgeBasesPaths.knowledgeBase(dataSource.knowledgeBaseId)}>
                {knowledgeBaseName}
              </RouterLink>
            ),
          },
          { label: 'Data source type', value: formatDataSourceType(dataSource) },
          {
            label: 'Source link',
            value: dataSource.s3Uri ? (
              <CopyableValue label="Source link" value={dataSource.s3Uri} />
            ) : (
              EMPTY_VALUE
            ),
          },
          ...(dataSource.bucketOwnerAccountId
            ? [{ label: 'S3 bucket owner', value: dataSource.bucketOwnerAccountId }]
            : []),
          {
            label: 'Data deletion policy',
            value: formatDataDeletionPolicy(dataSource.dataDeletionPolicy),
          },
          ...ingestionItems(dataSource, modelName),
          { label: 'Description', value: dataSource.description ?? EMPTY_VALUE },
          { label: 'Creation time', value: formatDateTime(dataSource.createdAt) },
          { label: 'Last updated time', value: formatDateTime(dataSource.updatedAt) },
        ]}
      />
    </Container>
  );
}

/** Bedrock takes and lists single documents of these two types only. */
function hasDocuments(
  dataSource: DataSource,
): dataSource is DataSource & { type: 'CUSTOM' | 'S3' } {
  return dataSource.type === 'CUSTOM' || dataSource.type === 'S3';
}

/** Data source details, documents and sync history, built without a capture. */
export function DataSourceDetailsPage() {
  const { knowledgeBaseId = '', dataSourceId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const knowledgeBase = useKnowledgeBase(knowledgeBaseId);
  const {
    data: dataSource,
    error,
    isPending,
    refetch,
  } = useDataSource(knowledgeBaseId, dataSourceId);
  const jobs = useIngestionJobs(knowledgeBaseId, dataSourceId);
  const startSync = useStartIngestionJob();
  const [isDeleting, setIsDeleting] = useState(false);
  const detailsPath = knowledgeBasesPaths.knowledgeBase(knowledgeBaseId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Data source not found"
        message={`The Knowledge Base has no data source with the ID ${dataSourceId}.`}
        backHref={detailsPath}
        backText="View the Knowledge Base"
      />
    );
  }

  const latestJob = jobs.data?.[0] ?? null;
  const isSyncable = dataSource !== undefined && canSync(dataSource, latestJob);

  function sync(): void {
    if (!dataSource) return;
    startSync.mutate(
      { knowledgeBaseId, dataSourceId },
      {
        onSuccess: () =>
          notify({ type: 'success', content: `Sync started for ${dataSource.name}.` }),
        onError: (syncError) => reportError(syncError, 'Failed to start the sync'),
      },
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="data source"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !dataSource) return <LoadingState text="Loading data source" />;
    const failure = toSyncFailure(dataSource, latestJob);
    const emptySync = toEmptySync(dataSource, latestJob);
    return (
      <SpaceBetween size="l">
        {dataSource.failureReasons.length > 0 && (
          <Alert type="error" header="The data source reported failures">
            {dataSource.failureReasons.join(' ')}
          </Alert>
        )}
        {failure && (
          <SyncFailuresAlert
            failures={[failure]}
            vectorStore={knowledgeBase.data?.vectorStore ?? null}
          />
        )}
        {emptySync && <EmptySyncsAlert syncs={[emptySync]} />}
        <DataSourceOverview
          dataSource={dataSource}
          knowledgeBaseName={knowledgeBase.data?.name ?? knowledgeBaseId}
        />
        {hasSyncs(dataSource) && (
          <SyncHistory knowledgeBaseId={knowledgeBaseId} dataSourceId={dataSourceId} />
        )}
        {/* The documents of a data source can't be read while it is being deleted */}
        {hasDocuments(dataSource) && dataSource.status !== 'DELETING' && (
          <DocumentsTable dataSource={dataSource} latestSync={latestJob} />
        )}
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            dataSource && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={dataSource.status === 'DELETING'}
                  onClick={() => setIsDeleting(true)}
                >
                  Delete
                </Button>
                <Button
                  disabled={dataSource.status === 'DELETING'}
                  onClick={() =>
                    navigate(knowledgeBasesPaths.editDataSource(knowledgeBaseId, dataSourceId))
                  }
                >
                  Edit
                </Button>
                {hasSyncs(dataSource) && (
                  <DoubleClickGuard>
                    <Button
                      variant="primary"
                      disabled={!isSyncable}
                      loading={startSync.isPending}
                      onClick={sync}
                    >
                      Sync
                    </Button>
                  </DoubleClickGuard>
                )}
              </SpaceBetween>
            )
          }
        >
          {dataSource?.name ?? dataSourceId}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && dataSource && (
        <DeleteDataSourceModal
          knowledgeBaseId={knowledgeBaseId}
          dataSource={dataSource}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(detailsPath)}
        />
      )}
    </ContentLayout>
  );
}
