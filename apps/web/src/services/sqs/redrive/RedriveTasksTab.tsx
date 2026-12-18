import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import type { QueueDetail } from '../../../api/types';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { sqsPaths } from '../sqs-paths';
import type { MessageMoveTask } from './redrive-api';
import { useCancelRedrive, useRedriveTasks } from './redrive-queries';

const RUNNING_STATUS = 'RUNNING';

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  RUNNING: 'in-progress',
  COMPLETED: 'success',
  CANCELLING: 'pending',
  CANCELLED: 'stopped',
  FAILED: 'error',
};

function capitalize(status: string): string {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function TaskStatus({ task }: { task: MessageMoveTask }) {
  const label = capitalize(task.status);
  return (
    <StatusIndicator type={STATUS_TYPES[task.status] ?? 'info'}>
      {task.failureReason ? `${label}: ${task.failureReason}` : label}
    </StatusIndicator>
  );
}

function formatProgress(task: MessageMoveTask): string {
  return task.messagesToMove === null
    ? String(task.messagesMoved)
    : `${task.messagesMoved} of ${task.messagesToMove}`;
}

const COLUMNS: TableProps.ColumnDefinition<MessageMoveTask>[] = [
  {
    id: 'started',
    header: 'Date started',
    cell: (task) => formatDateTime(task.startedAt),
    isRowHeader: true,
  },
  { id: 'status', header: 'Status', cell: (task) => <TaskStatus task={task} /> },
  { id: 'messages', header: 'Messages moved', cell: formatProgress },
  {
    id: 'destination',
    header: 'Message destination',
    cell: (task) => task.destinationArn ?? 'Source queue(s)',
  },
  {
    id: 'velocity',
    header: 'Velocity control settings',
    cell: (task) =>
      task.maxMessagesPerSecond === null
        ? 'System optimized'
        : `${task.maxMessagesPerSecond} ${task.maxMessagesPerSecond === 1 ? 'message' : 'messages'} per second`,
  },
];

/** The recent redrives from this queue. Built without a capture. */
export function RedriveTasksTab({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data, error, isPending, isFetching, refetch } = useRedriveTasks(queue.name);
  const cancelRedrive = useCancelRedrive(queue.name);
  const tasks = data ?? [];
  const runningTask = tasks.find((task) => task.status === RUNNING_STATUS && task.taskHandle);

  function cancelRunningTask(): void {
    if (!runningTask?.taskHandle) return;
    cancelRedrive.mutate(runningTask.taskHandle, {
      onSuccess: ({ messagesMoved }) =>
        notify({
          type: 'success',
          content: `The redrive from queue ${queue.name} was cancelled after ${messagesMoved} messages.`,
        }),
      onError: (cancelError) => reportError(cancelError, 'Failed to cancel the redrive'),
    });
  }

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="redrive tasks"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        items={tasks}
        columnDefinitions={COLUMNS}
        loading={isPending}
        loadingText="Loading redrive tasks"
        wrapLines
        ariaLabels={{ tableLabel: 'Dead-letter queue redrive tasks' }}
        header={
          <Header
            variant="h2"
            counter={isPending ? undefined : `(${tasks.length})`}
            info={<InfoLink topic="Dead-letter queue redrive tasks" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh redrive tasks"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!runningTask}
                  disabledReason="No redrive is running."
                  loading={cancelRedrive.isPending}
                  onClick={cancelRunningTask}
                >
                  Cancel DLQ redrive
                </Button>
                <Button onClick={() => navigate(sqsPaths.startRedrive(queue.name))}>
                  Start DLQ redrive
                </Button>
              </SpaceBetween>
            }
          >
            Dead-letter queue redrive tasks
          </Header>
        }
        empty={
          <EmptyState
            title="No redrive tasks"
            description="No messages have been moved out of this queue recently."
          />
        }
      />
    </SpaceBetween>
  );
}
