import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { lightsailPaths } from '../lightsail-paths';
import { formatSnapshotSize, formatSourceType } from './snapshots-format';
import { isExportInProgress, useExportRecords } from './snapshots-queries';
import type { ExportRecordSummary } from './snapshots-types';

const TITLE = 'Exports';

const SOURCE_COLUMNS: TableProps.ColumnDefinition<ExportRecordSummary>[] = [
  {
    id: 'source',
    header: 'Snapshot',
    isRowHeader: true,
    cell: (record) => record.sourceName ?? EMPTY_VALUE,
  },
  { id: 'type', header: 'Type', cell: (record) => formatSourceType(record.sourceType) },
  {
    id: 'resource',
    header: 'Source resource',
    cell: (record) => record.fromResourceName ?? EMPTY_VALUE,
  },
  { id: 'size', header: 'Size', cell: (record) => formatSnapshotSize(record.sizeInGb) },
  {
    id: 'state',
    header: 'Status',
    cell: (record) => <ResourceStateIndicator state={record.state} />,
  },
];

/**
 * Exports, as captured: the header and "Current tasks" with "View snapshots". The completed
 * exports below (built without a capture) list what each export made in Amazon EC2.
 */
export function ExportsPage() {
  const records = useExportRecords();
  const followLink = useFollowLink();
  const all = records.data ?? [];
  const running = all.filter(isExportInProgress);
  const finished = all.filter((record) => !isExportInProgress(record));

  function renderCurrentTasks() {
    if (records.isPending) return <Box variant="p">Loading tasks...</Box>;
    if (running.length === 0) {
      return <Box variant="p">There are no tasks currently in progress.</Box>;
    }
    return (
      <Table
        variant="embedded"
        items={running}
        trackBy="name"
        ariaLabels={{ tableLabel: 'Current tasks' }}
        columnDefinitions={[
          ...SOURCE_COLUMNS,
          {
            id: 'started',
            header: 'Start time',
            cell: (record) => formatDateTime(record.createdAt),
          },
        ]}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={TITLE} />}
          description="Export Lightsail instance and disk snapshots to Amazon Elastic Compute Cloud (Amazon EC2). You can create EC2 instances from your exported snapshots after the export is complete."
        >
          {TITLE}
        </Header>
      }
    >
      {records.error ? (
        <ResourceErrorAlert
          error={records.error}
          resourceLabel="exports"
          onRetry={() => void records.refetch()}
        />
      ) : (
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Current tasks</Header>}>
            <SpaceBetween size="m">
              {renderCurrentTasks()}
              <Box>
                <Button href={lightsailPaths.snapshots} onFollow={followLink}>
                  View snapshots
                </Button>
              </Box>
            </SpaceBetween>
          </Container>
          <Table
            items={finished}
            trackBy="name"
            loading={records.isPending}
            loadingText="Loading exports"
            ariaLabels={{ tableLabel: 'Completed exports' }}
            header={
              <Header
                variant="h2"
                counter={`(${finished.length})`}
                description="Export records stay for good: Lightsail has no API that deletes one."
              >
                Completed exports
              </Header>
            }
            columnDefinitions={[
              ...SOURCE_COLUMNS,
              {
                id: 'destination',
                header: 'Amazon EC2 resource',
                cell: (record) => record.destinationId ?? EMPTY_VALUE,
              },
              {
                id: 'created',
                header: 'Exported',
                cell: (record) => formatDateTime(record.createdAt),
              },
            ]}
            empty={
              <EmptyState
                title="No exports"
                description="Export an instance or disk snapshot from the Snapshots page."
              />
            }
          />
        </SpaceBetween>
      )}
    </ContentLayout>
  );
}
