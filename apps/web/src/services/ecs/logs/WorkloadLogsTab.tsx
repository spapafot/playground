import Button from '@cloudscape-design/components/button';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import {
  CLEAR_RANGE_ID,
  RELATIVE_RANGES,
  toTimeRange,
} from '../../cloudwatch/logs/log-events/log-events-model';
import { formatEventTimestamp } from '../../cloudwatch/logs/logs-format';
import type { ContainerLogConfiguration } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
import {
  useWorkloadLogs,
  type LogsWorkload,
  type WorkloadLogEvent,
  type WorkloadLogsFilter,
} from './workload-logs-queries';
import './workload-logs.css';

const ALL_CONTAINERS = { value: '', label: 'All containers' };
const TIMESTAMP_COLUMN_WIDTH = 260;
const NAME_COLUMN_WIDTH = 180;
const FILTER_ROW_GRID = [
  { colspan: { default: 12, s: 3 } },
  { colspan: { default: 12, s: 5 } },
  { colspan: { default: 12, s: 4 } },
];
const RANGE_OPTIONS = [
  { id: CLEAR_RANGE_ID, text: 'Clear' },
  ...RELATIVE_RANGES.map((range) => ({ id: range.id, text: range.label })),
];

export interface LoggingContainer {
  name: string;
  logConfiguration: ContainerLogConfiguration | null;
}

interface WorkloadLogsTabProps {
  workload: LogsWorkload;
  containers: readonly LoggingContainer[];
}

/** The log stream of the shown container of a task, or else its log group. */
function cloudWatchHref(
  workload: LogsWorkload,
  container: LoggingContainer | undefined,
): string | null {
  const configuration = container?.logConfiguration;
  if (!configuration) return null;
  return 'taskId' in workload
    ? cloudwatchPaths.logStream(
        configuration.logGroupName,
        `${configuration.streamPrefix}${workload.taskId}`,
      )
    : cloudwatchPaths.logGroup(configuration.logGroupName);
}

/**
 * The Logs tab of a task and of a service: what its containers wrote to CloudWatch Logs with the
 * awslogs driver. Built without a capture.
 */
export function WorkloadLogsTab({ workload, containers }: WorkloadLogsTabProps) {
  const [filterText, setFilterText] = useState('');
  const [rangeId, setRangeId] = useState<string | null>(null);
  const [filter, setFilter] = useState<WorkloadLogsFilter>({
    containerName: null,
    filterPattern: '',
    startTime: null,
  });
  const logs = useWorkloadLogs(workload, filter);
  const followLink = useFollowLink();
  const isTask = 'taskId' in workload;

  const loggingContainers = containers.filter((container) => container.logConfiguration);
  const logGroupNames = new Set(
    loggingContainers.map((container) => container.logConfiguration?.logGroupName),
  );
  const containerOptions = [
    ALL_CONTAINERS,
    ...loggingContainers.map(({ name }) => ({ value: name, label: name })),
  ];
  const shownContainer = filter.containerName
    ? loggingContainers.find((container) => container.name === filter.containerName)
    : loggingContainers[0];
  // One link can only open one log group, or one stream of a task
  const isOneTarget =
    filter.containerName !== null ||
    (isTask ? loggingContainers.length === 1 : logGroupNames.size === 1);
  const cloudWatchPage = isOneTarget ? cloudWatchHref(workload, shownContainer) : null;

  function selectRange(nextRangeId: string | null): void {
    setRangeId(nextRangeId);
    setFilter({ ...filter, startTime: toTimeRange(nextRangeId).startTime ?? null });
  }

  function refresh(): void {
    // A quick range ends now, so it moves along; an unchanged filter is only read again
    if (rangeId === null) void logs.refetch();
    else selectRange(rangeId);
  }

  if (loggingContainers.length === 0) {
    return (
      <Table
        items={[]}
        columnDefinitions={[]}
        header={<Header info={<InfoLink topic="Logs" />}>Logs</Header>}
        empty={
          <EmptyState
            title="No log configuration"
            description="No container of the task definition sends its logs to CloudWatch Logs."
          />
        }
      />
    );
  }

  const columns: TableProps.ColumnDefinition<WorkloadLogEvent>[] = [
    {
      id: 'timestamp',
      header: 'Timestamp',
      cell: (row) => formatEventTimestamp(row.timestamp, 'local'),
      width: TIMESTAMP_COLUMN_WIDTH,
      verticalAlign: 'top',
    },
    {
      id: 'message',
      header: 'Message',
      cell: (row) => <span className="ecs-log-message">{row.message}</span>,
      verticalAlign: 'top',
    },
    ...(isTask
      ? []
      : [
          {
            id: 'task',
            header: 'Task',
            cell: (row: WorkloadLogEvent) => (
              <RouterLink href={ecsPaths.task(workload.cluster, row.taskId)}>
                {row.taskId}
              </RouterLink>
            ),
            width: NAME_COLUMN_WIDTH,
            verticalAlign: 'top' as const,
          },
        ]),
    {
      id: 'container',
      header: 'Container',
      cell: (row) => row.containerName,
      width: NAME_COLUMN_WIDTH,
      verticalAlign: 'top',
    },
  ];
  const events = logs.data?.pages.flatMap((page) => page.events) ?? [];
  const isFiltered = filter.filterPattern !== '' || filter.startTime !== null;

  return (
    <SpaceBetween size="m">
      {logs.error && (
        <ResourceErrorAlert
          error={logs.error}
          resourceLabel="log events"
          onRetry={() => void logs.refetch()}
        />
      )}
      <Table<WorkloadLogEvent>
        items={events}
        trackBy="id"
        columnDefinitions={columns}
        resizableColumns
        wrapLines
        contentDensity="compact"
        loading={logs.isPending}
        loadingText="Loading log events"
        ariaLabels={{ tableLabel: 'Log events' }}
        header={
          <Header
            info={<InfoLink topic="Logs" />}
            description={
              isTask ? undefined : 'The logs of running tasks and of tasks that stopped recently.'
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh logs"
                  loading={logs.isRefetching && !logs.isFetchingNextPage}
                  onClick={refresh}
                />
                <Button
                  href={cloudWatchPage ?? undefined}
                  disabled={!cloudWatchPage}
                  onFollow={followLink}
                >
                  View in CloudWatch
                </Button>
              </SpaceBetween>
            }
          >
            Logs
          </Header>
        }
        filter={
          <Grid gridDefinition={FILTER_ROW_GRID}>
            <Select
              ariaLabel="Container"
              selectedOption={
                containerOptions.find((option) => option.value === (filter.containerName ?? '')) ??
                null
              }
              options={containerOptions}
              onChange={({ detail }) =>
                setFilter({ ...filter, containerName: detail.selectedOption.value || null })
              }
            />
            <Input
              type="search"
              value={filterText}
              placeholder="Find log events - press enter to search"
              ariaLabel="Find log events"
              clearAriaLabel="Clear"
              onChange={({ detail }) => {
                setFilterText(detail.value);
                if (detail.value === '') setFilter({ ...filter, filterPattern: '' });
              }}
              onKeyDown={({ detail }) => {
                if (detail.key === 'Enter') {
                  setFilter({ ...filter, filterPattern: filterText.trim() });
                }
              }}
            />
            <SegmentedControl
              label="Time range"
              selectedId={rangeId ?? CLEAR_RANGE_ID}
              options={RANGE_OPTIONS}
              onChange={({ detail }) =>
                selectRange(detail.selectedId === CLEAR_RANGE_ID ? null : detail.selectedId)
              }
            />
          </Grid>
        }
        footer={
          logs.hasNextPage ? (
            <Button
              variant="inline-link"
              loading={logs.isFetchingNextPage}
              onClick={() => void logs.fetchNextPage()}
            >
              Load more
            </Button>
          ) : undefined
        }
        empty={
          isFiltered ? (
            <EmptyState
              title="No matches"
              description="No log events match the filter in the selected time range."
            />
          ) : (
            <EmptyState title="No log events" description="The containers wrote no logs yet." />
          )
        }
      />
    </SpaceBetween>
  );
}
