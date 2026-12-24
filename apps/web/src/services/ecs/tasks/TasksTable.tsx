import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import {
  formatEcsStatus,
  formatTaskCpu,
  formatTaskMemory,
  statusIndicatorType,
} from '../clusters/clusters-format';
import { useTasks } from '../clusters/clusters-queries';
import type { DesiredStatusFilter, TaskSummary } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
import { StopTasksModal } from './StopTasksModal';
import { matchCountText } from '../../../utils/match-count';

const DESIRED_STATUS_OPTIONS: SelectProps.Option[] = [
  { value: 'RUNNING', label: 'Running' },
  { value: 'STOPPED', label: 'Stopped' },
  { value: 'ANY', label: 'Any desired status' },
];

type StopAction = 'stop-selected' | 'stop-all';

function columnDefinitions(cluster: string): TableProps.ColumnDefinition<TaskSummary>[] {
  return [
    {
      id: 'task',
      header: 'Task',
      cell: (task) => (
        <RouterLink href={ecsPaths.task(cluster, task.taskId)}>{task.taskId}</RouterLink>
      ),
      sortingField: 'taskId',
      isRowHeader: true,
    },
    {
      id: 'lastStatus',
      header: 'Last status',
      cell: (task) => (
        <StatusIndicator type={statusIndicatorType(task.lastStatus)}>
          {formatEcsStatus(task.lastStatus)}
        </StatusIndicator>
      ),
      sortingField: 'lastStatus',
    },
    {
      id: 'desiredStatus',
      header: 'Desired status',
      cell: (task) => formatEcsStatus(task.desiredStatus),
      sortingField: 'desiredStatus',
    },
    {
      id: 'taskDefinition',
      header: 'Task definition',
      cell: (task) =>
        task.taskDefinition ? (
          <RouterLink href={ecsPaths.taskDefinition(task.taskDefinition)}>
            {task.taskDefinition}
          </RouterLink>
        ) : (
          EMPTY_VALUE
        ),
      sortingField: 'taskDefinition',
    },
    {
      id: 'healthStatus',
      header: 'Health status',
      cell: (task) => formatEcsStatus(task.healthStatus),
    },
    {
      id: 'createdAt',
      header: 'Created at',
      cell: (task) => formatDateTime(task.createdAt),
      sortingField: 'createdAt',
    },
    { id: 'startedBy', header: 'Started by', cell: (task) => task.startedBy ?? EMPTY_VALUE },
    { id: 'group', header: 'Group', cell: (task) => task.group ?? EMPTY_VALUE },
    {
      id: 'launchType',
      header: 'Launch type',
      cell: (task) => task.capacityProviderName ?? task.launchType ?? EMPTY_VALUE,
    },
    { id: 'cpu', header: 'CPU', cell: (task) => formatTaskCpu(task.cpu) },
    { id: 'memory', header: 'Memory', cell: (task) => formatTaskMemory(task.memory) },
  ];
}

function matchesTask(task: TaskSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [task.taskId, task.taskDefinition, task.group, task.startedBy].some((field) =>
    field?.toLowerCase().includes(searchText),
  );
}

interface TasksTableProps {
  cluster: string;
  /** Lists only this service's tasks, without "Run new task". */
  serviceName?: string;
}

/** The Tasks tab of the cluster and service pages, built without a capture. */
export function TasksTable({ cluster, serviceName }: TasksTableProps) {
  const navigate = useNavigate();
  const [desiredStatus, setDesiredStatus] = useState<DesiredStatusFilter>('RUNNING');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [stopTaskIds, setStopTaskIds] = useState<string[] | null>(null);
  const {
    data: tasks,
    error,
    isPending,
    isFetching,
    refetch,
  } = useTasks(cluster, {
    desiredStatus,
    serviceName,
  });
  const runButton = serviceName ? undefined : (
    <Button onClick={() => navigate(ecsPaths.runTask(cluster))}>Run new task</Button>
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(tasks ?? [], {
      filtering: {
        filteringFunction: matchesTask,
        empty: (
          <EmptyState title="No tasks" description="No tasks to display." action={runButton} />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No tasks match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      selection: { trackBy: 'taskId', keepSelection: true },
    });

  const selectedTasks = (collectionProps.selectedItems ?? []).filter(
    (task) => task.lastStatus !== 'STOPPED',
  );
  const runningTaskIds = (tasks ?? [])
    .filter((task) => task.desiredStatus === 'RUNNING')
    .map((task) => task.taskId);

  function runStopAction(action: StopAction): void {
    setStopTaskIds(
      action === 'stop-all' ? runningTaskIds : selectedTasks.map((task) => task.taskId),
    );
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="tasks" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(cluster)}
        resizableColumns
        selectionType="multi"
        trackBy="taskId"
        loading={isPending}
        loadingText="Loading tasks"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Task selection',
          allItemsSelectionLabel: () => 'Select all tasks',
          itemSelectionLabel: (_selection, task) => `Select ${task.taskId}`,
          tableLabel: 'Tasks',
        }}
        header={
          <Header
            counter={`(${tasks?.length ?? 0})`}
            info={<InfoLink topic="Tasks" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh tasks"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <ButtonDropdown
                  items={[
                    {
                      id: 'stop-selected',
                      text: 'Stop selected',
                      disabled: selectedTasks.length === 0,
                    },
                    { id: 'stop-all', text: 'Stop all', disabled: runningTaskIds.length === 0 },
                  ]}
                  onItemClick={({ detail }) => runStopAction(detail.id as StopAction)}
                >
                  Stop
                </ButtonDropdown>
                {!serviceName && (
                  <Button variant="primary" onClick={() => navigate(ecsPaths.runTask(cluster))}>
                    Run new task
                  </Button>
                )}
              </SpaceBetween>
            }
          >
            Tasks
          </Header>
        }
        filter={
          <SpaceBetween direction="horizontal" size="xs">
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Filter tasks"
              filteringAriaLabel="Filter tasks"
              countText={matchCountText(filteredItemsCount)}
            />
            <Select
              ariaLabel="Filter desired status"
              options={DESIRED_STATUS_OPTIONS}
              selectedOption={
                DESIRED_STATUS_OPTIONS.find((option) => option.value === desiredStatus) ?? null
              }
              onChange={({ detail }) => {
                setDesiredStatus(detail.selectedOption.value as DesiredStatusFilter);
                actions.setSelectedItems([]);
              }}
            />
          </SpaceBetween>
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="tasks"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {stopTaskIds && (
        <StopTasksModal
          cluster={cluster}
          taskIds={stopTaskIds}
          onDismiss={() => setStopTaskIds(null)}
          onStopped={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
