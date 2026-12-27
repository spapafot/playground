import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import './exports-table.css';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { s3Paths } from '../../../s3/s3-paths';
import { rdsPaths } from '../../rds-paths';
import {
  exportFolder,
  exportStatusType,
  formatExportStatus,
  formatSourceType,
  isExportRunning,
  parseExportSource,
} from '../backups-format';
import { useCancelExportTasks, useExportTasks } from '../backups-queries';
import type { ExportTask } from '../backups-types';

const RESOURCE_LABEL = 'exports';
const TITLE = 'Exports In Amazon S3';
const ALL_SOURCE_TYPES: SelectProps.Option = { value: 'all', label: 'All Source Types' };
const SOURCE_TYPE_OPTIONS: SelectProps.Option[] = [
  ALL_SOURCE_TYPES,
  { value: 'SNAPSHOT', label: 'Snapshot' },
  { value: 'CLUSTER', label: 'Cluster' },
];

function SourceLink({ task }: { task: ExportTask }) {
  const source = parseExportSource(task.sourceArn);
  if (!source) return <>{task.sourceArn || EMPTY_VALUE}</>;
  const href =
    source.resource === 'snapshot'
      ? rdsPaths.snapshot(source.kind, source.id)
      : rdsPaths.database(source.kind, source.id);
  return <RouterLink href={href}>{source.id}</RouterLink>;
}

function ExportStatus({ task }: { task: ExportTask }) {
  return (
    <SpaceBetween size="xxxs">
      <StatusIndicator type={exportStatusType(task.status)}>
        {formatExportStatus(task.status)}
      </StatusIndicator>
      {task.failureCause && <Box variant="small">{task.failureCause}</Box>}
    </SpaceBetween>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ExportTask>[] = [
  { id: 'name', header: 'Name', cell: (task) => task.id, sortingField: 'id', isRowHeader: true },
  {
    id: 'sourceType',
    header: 'Source type',
    cell: (task) => formatSourceType(task.sourceType),
    sortingField: 'sourceType',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (task) => <ExportStatus task={task} />,
    sortingField: 'status',
  },
  {
    id: 'bucket',
    header: 'S3 bucket',
    cell: (task) => (
      <RouterLink href={s3Paths.folder(task.s3Bucket, exportFolder(task))}>
        {task.s3Bucket}
      </RouterLink>
    ),
    sortingField: 's3Bucket',
  },
  { id: 'source', header: 'Source', cell: (task) => <SourceLink task={task} /> },
  {
    id: 'snapshotTime',
    header: 'Source creation time',
    cell: (task) => formatDateTime(task.snapshotTime),
    sortingField: 'snapshotTime',
  },
  {
    id: 'startTime',
    header: 'Export task start time',
    cell: (task) => formatDateTime(task.taskStartTime),
    sortingField: 'taskStartTime',
  },
  {
    id: 'endTime',
    header: 'Export task end time',
    cell: (task) => formatDateTime(task.taskEndTime),
    sortingField: 'taskEndTime',
  },
];

function matchesTask(task: ExportTask, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [task.id, task.sourceArn, task.s3Bucket, formatExportStatus(task.status)].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

interface CancelExportsModalProps {
  tasks: readonly ExportTask[];
  onDismiss: () => void;
}

/** Built without a capture. Mount it while it is open. */
function CancelExportsModal({ tasks, onDismiss }: CancelExportsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const cancelTasks = useCancelExportTasks();
  const subject = tasks.length === 1 ? `export ${tasks[0]?.id}` : `${tasks.length} exports`;

  function confirm(): void {
    cancelTasks.mutate(
      tasks.map((task) => task.id),
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Canceling ${subject}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to cancel ${subject}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Cancel export?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={cancelTasks.isPending} onClick={confirm}>
                Cancel export
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="xs">
        <Box variant="span">
          Cancel {subject}? The data already written to Amazon S3 stays in the bucket.
        </Box>
      </SpaceBetween>
    </Modal>
  );
}

interface ExportsTableProps {
  /**
   * The Exports in Amazon S3 page titles the table as its h1 (as captured); the Snapshots tab
   * holds it under the page's own h1.
   */
  headingTag: 'h1' | 'h2';
}

/** The "Exports In Amazon S3" table, on its own page and on the Snapshots page's tab. */
export function ExportsTable({ headingTag }: ExportsTableProps) {
  const { data: tasks, error, isPending, refetch } = useExportTasks();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [sourceType, setSourceType] = useState<SelectProps.Option>(ALL_SOURCE_TYPES);
  const [isCanceling, setIsCanceling] = useState(false);
  const visibleTasks = (tasks ?? []).filter(
    (task) => sourceType.value === ALL_SOURCE_TYPES.value || task.sourceType === sourceType.value,
  );

  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(
    visibleTasks,
    {
      filtering: {
        filteringFunction: matchesTask,
        // The source type select filters before the collection, so "empty" can mean "no match"
        empty:
          (tasks ?? []).length > 0 ? (
            <EmptyState
              title="No matches"
              description="No exports match the filter."
              action={<Button onClick={() => setSourceType(ALL_SOURCE_TYPES)}>Clear filter</Button>}
            />
          ) : (
            <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
              No exports created, create an export from a specific snapshot
            </Box>
          ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No exports match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'snapshotTime' }, isDescending: true },
      },
      selection: { trackBy: 'id', keepSelection: true },
    },
  );

  // Act on the tasks as they are now: the selection keeps the rows it had when clicked
  const selectedIds = new Set((collectionProps.selectedItems ?? []).map((task) => task.id));
  const selected = (tasks ?? []).filter((task) => selectedIds.has(task.id));
  const canCancel = selected.length > 0 && selected.every((task) => isExportRunning(task.status));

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
        selectionType="multi"
        variant="container"
        loading={isPending}
        loadingText="Loading exports"
        columnDefinitions={COLUMN_DEFINITIONS}
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          allItemsSelectionLabel: () => 'Select all exports',
          itemSelectionLabel: (_selection, task) => `Select ${task.id}`,
          tableLabel: `${TITLE} Table`,
        }}
        header={
          <Header
            variant="h2"
            headingTagOverride={headingTag}
            counter={`(${visibleTasks.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel="Refresh" onClick={() => void refetch()} />
                <Button disabled={!canCancel} onClick={() => setIsCanceling(true)}>
                  Cancel
                </Button>
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        filter={
          <div className="rds-exports-filter">
            <div className="rds-exports-filter__text">
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Filter exports in Amazon S3"
                filteringAriaLabel="Filter exports in Amazon S3"
              />
            </div>
            <div className="rds-exports-filter__select">
              <Select
                selectedOption={sourceType}
                options={SOURCE_TYPE_OPTIONS}
                ariaLabel="Source type"
                onChange={({ detail }) => setSourceType(detail.selectedOption)}
              />
            </div>
          </div>
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isCanceling && (
        <CancelExportsModal
          tasks={selected.filter((task) => isExportRunning(task.status))}
          onDismiss={() => setIsCanceling(false)}
        />
      )}
    </SpaceBetween>
  );
}
