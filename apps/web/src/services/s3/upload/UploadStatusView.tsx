import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import ProgressBar from '@cloudscape-design/components/progress-bar';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import { s3Paths } from '../s3-paths';
import { DestinationLink } from './DestinationContainer';
import {
  buildObjectKey,
  formatItemsCounter,
  formatUploadShare,
  summarizeUploads,
  type UploadEntry,
  type UploadStatus,
  type UploadSummary,
} from './upload-items';
import type { UploadSettings } from './upload-settings';
import { UploadConfigurationTab } from './UploadConfigurationTab';
import { PAGINATION_LABELS, UPLOAD_ITEM_COLUMNS } from './UploadFilesTable';
import type { UploadPhase } from './use-upload-queue';
import { matchCountText } from '../../../utils/match-count';

const PAGE_SIZE = 50;
const SUMMARY_COLUMNS = 3;
const PERCENT = 100;
const FILES_TAB_ID = 'files';
const CONFIGURATION_TAB_ID = 'configuration';

const STATUS_INDICATORS: Record<UploadStatus, { type: StatusIndicatorProps.Type; text: string }> = {
  pending: { type: 'pending', text: 'Pending' },
  'in-progress': { type: 'in-progress', text: 'In progress' },
  succeeded: { type: 'success', text: 'Succeeded' },
  failed: { type: 'error', text: 'Failed' },
};

function UploadSummaryContainer({
  bucketName,
  prefix,
  summary,
  isRunning,
}: {
  bucketName: string;
  prefix: string;
  summary: UploadSummary;
  isRunning: boolean;
}) {
  const failedText = formatUploadShare(summary.failedCount, summary.failedBytes, summary);
  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <SpaceBetween size="l">
        {isRunning && (
          <ProgressBar
            label="Uploading"
            value={(summary.completedCount / Math.max(summary.totalCount, 1)) * PERCENT}
            additionalInfo={`${summary.completedCount} of ${summary.totalCount} files`}
          />
        )}
        <KeyValuePairs
          columns={SUMMARY_COLUMNS}
          items={[
            {
              label: 'Destination',
              value: <DestinationLink bucketName={bucketName} prefix={prefix} />,
            },
            {
              label: 'Succeeded',
              value: (
                <StatusIndicator type="success">
                  {formatUploadShare(summary.succeededCount, summary.succeededBytes, summary)}
                </StatusIndicator>
              ),
            },
            {
              label: 'Failed',
              value:
                summary.failedCount > 0 ? (
                  <StatusIndicator type="error">{failedText}</StatusIndicator>
                ) : (
                  failedText
                ),
            },
          ]}
        />
      </SpaceBetween>
    </Container>
  );
}

function matchesEntryName(entry: UploadEntry, filteringText: string): boolean {
  return entry.item.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

function buildColumnDefinitions(
  bucketName: string,
  prefix: string,
): TableProps.ColumnDefinition<UploadEntry>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      isRowHeader: true,
      // Only an uploaded file has an object page to link to.
      cell: ({ item, status }) =>
        status === 'succeeded' ? (
          <RouterLink href={s3Paths.object(bucketName, { key: buildObjectKey(prefix, item) })}>
            {item.name}
          </RouterLink>
        ) : (
          item.name
        ),
    },
    { id: 'folder', header: 'Folder', cell: ({ item }) => UPLOAD_ITEM_COLUMNS.folder(item) },
    { id: 'type', header: 'Type', cell: ({ item }) => UPLOAD_ITEM_COLUMNS.type(item) },
    { id: 'size', header: 'Size', cell: ({ item }) => UPLOAD_ITEM_COLUMNS.size(item) },
    {
      id: 'status',
      header: 'Status',
      cell: ({ status }) => {
        const indicator = STATUS_INDICATORS[status];
        return <StatusIndicator type={indicator.type}>{indicator.text}</StatusIndicator>;
      },
    },
    {
      id: 'error',
      header: 'Error',
      cell: ({ errorMessage }) =>
        errorMessage ?? <Box color="text-status-inactive">{EMPTY_VALUE}</Box>,
    },
  ];
}

function UploadStatusTable({
  bucketName,
  prefix,
  entries,
}: {
  bucketName: string;
  prefix: string;
  entries: UploadEntry[];
}) {
  const collection = useCollection(entries, {
    filtering: {
      filteringFunction: matchesEntryName,
      noMatch: <EmptyState title="No matches" description="No files match the filter." />,
    },
    pagination: { pageSize: PAGE_SIZE },
  });

  return (
    <Table
      {...collection.collectionProps}
      items={collection.items}
      columnDefinitions={buildColumnDefinitions(bucketName, prefix)}
      trackBy={(entry) => entry.item.id}
      ariaLabels={{ tableLabel: 'Files and folders' }}
      header={
        <Header counter={formatItemsCounter(entries.map((entry) => entry.item))}>
          Files and folders
        </Header>
      }
      filter={
        <TextFilter
          {...collection.filterProps}
          filteringPlaceholder="Find by name"
          filteringAriaLabel="Find by name"
          countText={matchCountText(collection.filteredItemsCount)}
        />
      }
      pagination={<Pagination {...collection.paginationProps} ariaLabels={PAGINATION_LABELS} />}
    />
  );
}

interface UploadStatusViewProps {
  bucketName: string;
  prefix: string;
  entries: UploadEntry[];
  phase: UploadPhase;
  /** What every object was uploaded with. */
  settings: UploadSettings;
}

export function UploadStatusHeader({ onClose }: { onClose: () => void }) {
  return (
    <Header
      variant="h1"
      actions={
        <Button variant="primary" onClick={onClose}>
          Close
        </Button>
      }
    >
      Upload: status
    </Header>
  );
}

export function UploadStatusView({
  bucketName,
  prefix,
  entries,
  phase,
  settings,
}: UploadStatusViewProps) {
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        After you navigate away from this page, the following information is no longer available.
      </Alert>
      <UploadSummaryContainer
        bucketName={bucketName}
        prefix={prefix}
        summary={summarizeUploads(entries)}
        isRunning={phase === 'running'}
      />
      <Tabs
        ariaLabel="Upload results"
        tabs={[
          {
            id: FILES_TAB_ID,
            label: 'Files and folders',
            content: (
              <UploadStatusTable bucketName={bucketName} prefix={prefix} entries={entries} />
            ),
          },
          {
            id: CONFIGURATION_TAB_ID,
            label: 'Configuration',
            content: (
              <UploadConfigurationTab
                settings={settings}
                isDirectoryBucket={isDirectoryBucketName(bucketName)}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}
