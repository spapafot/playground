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
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { formatDataSourceChunking, formatDataSourceParser } from './data-source-format';
import { DeleteDataSourceModal } from './DeleteDataSourceModal';
import { EmptySyncsAlert } from './EmptySyncsAlert';
import {
  canStopSync,
  canSync,
  dataSourceStatus,
  formatDataDeletionPolicy,
  formatDataSourceType,
  hasSyncs,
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
  const {
    data: jobs,
    error,
    isPending,
    isFetching,
    refetch,
  } = useIngestionJobs(knowledgeBaseId, dataSourceId);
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
  });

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
      trackBy="id"
      loading={isPending}
      loadingText="Loading sync history"
      resizableColumns
      ariaLabels={{ tableLabel: 'Sync history' }}
      header={
        <Header
          counter={`(${jobs?.length ?? 0})`}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh sync history"
              loading={isFetching && !isPending}
              onClick={() => void refetch()}
            />
          }
        >
          Sync history
        </Header>
      }
      pagination={<Pagination {...paginationProps} />}
    />
  );
}

/** "Name and description" of the console, with what Playground adds after its first four values. */
function NameAndDescription({ dataSource }: { dataSource: DataSource }) {
  const status = dataSourceStatus(dataSource.status);
  return (
    <Container header={<Header variant="h2">Name and description</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Data source type', value: formatDataSourceType(dataSource) },
          { label: 'Data source name', value: dataSource.name },
          { label: 'Description', value: dataSource.description ?? EMPTY_VALUE },
          {
            label: 'Data source ID',
            value: <CopyableValue label="Data source ID" value={dataSource.id} />,
          },
          {
            label: 'Status',
            value: <StatusIndicator type={status.type}>{status.label}</StatusIndicator>,
          },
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
          { label: 'Creation time', value: formatDateTime(dataSource.createdAt) },
          { label: 'Last updated time', value: formatDateTime(dataSource.updatedAt) },
        ]}
      />
    </Container>
  );
}

function ParsingAndChunking({ dataSource }: { dataSource: DataSource }) {
  const modelName = useModelName();
  const { parsing, kmsKeyArn } = dataSource;
  const parserModel =
    parsing?.strategy === 'BEDROCK_FOUNDATION_MODEL' ? ` (${modelName(parsing.modelArn)})` : '';
  return (
    <Container header={<Header variant="h2">Content parsing and chunking</Header>}>
      <KeyValuePairs
        columns={2}
        items={[
          {
            label: 'Parsing strategy',
            value: `${formatDataSourceParser(dataSource)}${parserModel}`,
          },
          { label: 'Text chunking strategy', value: formatDataSourceChunking(dataSource) },
          ...(parsing?.strategy === 'BEDROCK_FOUNDATION_MODEL' && parsing.prompt
            ? [{ label: 'Instructions for the parser', value: parsing.prompt }]
            : []),
          ...(kmsKeyArn
            ? [
                {
                  label: 'KMS key for transient data storage',
                  value: <CopyableValue value={kmsKeyArn} label="KMS key ARN" />,
                },
              ]
            : []),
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

/** Data source details. The sync history is Playground's own (docs/screens/bedrock-knowledge-bases.md). */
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
  const stopSync = useStopIngestionJob();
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

  function stop(job: IngestionJob): void {
    stopSync.mutate(
      { knowledgeBaseId, dataSourceId, ingestionJobId: job.id },
      {
        onSuccess: () => notify({ type: 'success', content: `Stopping sync ${job.id}.` }),
        onError: (stopError) => reportError(stopError, 'Failed to stop the sync'),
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
        <NameAndDescription dataSource={dataSource} />
        <ParsingAndChunking dataSource={dataSource} />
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
                {hasSyncs(dataSource) && (
                  <DoubleClickGuard>
                    <Button
                      iconName="refresh"
                      disabled={!isSyncable}
                      loading={startSync.isPending}
                      onClick={sync}
                    >
                      Sync
                    </Button>
                  </DoubleClickGuard>
                )}
                {hasSyncs(dataSource) && (
                  <DoubleClickGuard>
                    <Button
                      iconName="status-stopped"
                      disabled={!latestJob || !canStopSync(latestJob)}
                      loading={stopSync.isPending}
                      onClick={() => latestJob && stop(latestJob)}
                    >
                      Stop sync
                    </Button>
                  </DoubleClickGuard>
                )}
                <Button
                  disabled={dataSource.status === 'DELETING'}
                  onClick={() =>
                    navigate(knowledgeBasesPaths.editDataSource(knowledgeBaseId, dataSourceId))
                  }
                >
                  Edit
                </Button>
                <Button
                  disabled={dataSource.status === 'DELETING'}
                  onClick={() => setIsDeleting(true)}
                >
                  Delete
                </Button>
              </SpaceBetween>
            )
          }
        >
          Data source: {dataSource?.name ?? dataSourceId}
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
