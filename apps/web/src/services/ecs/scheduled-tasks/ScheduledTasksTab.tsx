import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths } from '../../eventbridge/eventbridge-paths';
import { parseTaskDefinitionParam } from '../clusters/workload-form-model';
import { ecsPaths } from '../ecs-paths';
import {
  SCHEDULE_BUS_NAME,
  useDeleteScheduledTask,
  useScheduledTasks,
  useSetScheduledTaskState,
} from './scheduled-tasks-queries';
import type { ScheduledTask } from './scheduled-tasks-types';

function hasRevision(taskDefinition: string): boolean {
  return parseTaskDefinitionParam(taskDefinition).revision !== null;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ScheduledTask>[] = [
  {
    id: 'ruleName',
    header: 'Rule name',
    cell: ({ ruleName }) => (
      <RouterLink href={eventbridgePaths.rule(SCHEDULE_BUS_NAME, ruleName)}>{ruleName}</RouterLink>
    ),
    sortingField: 'ruleName',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: ({ state }) => (
      <StatusIndicator type={state === 'ENABLED' ? 'success' : 'stopped'}>
        {state === 'ENABLED' ? 'Enabled' : 'Disabled'}
      </StatusIndicator>
    ),
    sortingField: 'state',
  },
  {
    id: 'schedule',
    header: 'Schedule',
    cell: ({ scheduleExpression }) => scheduleExpression,
    sortingField: 'scheduleExpression',
  },
  {
    id: 'taskDefinition',
    header: 'Task definition',
    cell: ({ taskDefinition }) => (
      <RouterLink href={ecsPaths.taskDefinition(taskDefinition)}>
        {hasRevision(taskDefinition) ? taskDefinition : `${taskDefinition} (always the latest)`}
      </RouterLink>
    ),
    sortingField: 'taskDefinition',
  },
  {
    id: 'taskCount',
    header: 'Tasks',
    cell: ({ taskCount }) => taskCount,
    sortingField: 'taskCount',
  },
];

function formatOtherTargets(count: number): string {
  return count === 1 ? 'Its other target goes too.' : `Its ${count} other targets go too.`;
}

function DeleteScheduledTaskModal({
  cluster,
  scheduledTask,
  onDismiss,
}: {
  cluster: string;
  scheduledTask: ScheduledTask;
  onDismiss: () => void;
}) {
  const deletion = useDeleteScheduledTask(cluster);
  const { ruleName, otherTargetCount } = scheduledTask;
  return (
    <DeleteResourceModal
      resourceType="scheduled task"
      name={ruleName}
      deletion={deletion}
      variables={ruleName}
      onDismiss={onDismiss}
    >
      This deletes its EventBridge rule. Tasks that are running already keep running.
      {otherTargetCount > 0 && ` ${formatOtherTargets(otherTargetCount)}`}
    </DeleteResourceModal>
  );
}

/** The cluster's Scheduled tasks tab, built without a capture. */
export function ScheduledTasksTab({ cluster }: { cluster: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const scheduledTasks = useScheduledTasks(cluster);
  const setState = useSetScheduledTaskState(cluster);
  const [deleting, setDeleting] = useState<ScheduledTask | null>(null);
  const createButton = (
    <Button onClick={() => navigate(ecsPaths.createScheduledTask(cluster))}>
      Create scheduled task
    </Button>
  );

  function toggleState({ ruleName, state }: ScheduledTask): void {
    const isEnabling = state === 'DISABLED';
    setState.mutate(
      { ruleName, state: isEnabling ? 'ENABLED' : 'DISABLED' },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Scheduled task ${ruleName} was ${isEnabling ? 'enabled' : 'disabled'}.`,
          }),
        onError: (error) =>
          reportError(error, `Failed to ${isEnabling ? 'enable' : 'disable'} scheduled task`),
      },
    );
  }

  return (
    <SpaceBetween size="m">
      <ResourceTable<ScheduledTask>
        title="Scheduled tasks"
        variant="container"
        info={<InfoLink topic="Scheduled tasks" />}
        description="Amazon EventBridge rules that run tasks on this cluster on a schedule."
        query={scheduledTasks}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ ruleName }) => ruleName}
        getName={({ ruleName }) => ruleName}
        getSearchTexts={({ ruleName, taskDefinition, scheduleExpression }) => [
          ruleName,
          taskDefinition,
          scheduleExpression,
        ]}
        emptyTitle="No scheduled tasks"
        emptyDescription="No rule runs tasks on this cluster."
        emptyAction={createButton}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              loading={setState.isPending}
              onClick={() => selected && toggleState(selected)}
            >
              {selected?.state === 'DISABLED' ? 'Enable' : 'Disable'}
            </Button>
            <Button
              disabled={!selected}
              onClick={() =>
                selected && navigate(ecsPaths.editScheduledTask(cluster, selected.ruleName))
              }
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
              Delete
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {deleting && (
        <DeleteScheduledTaskModal
          cluster={cluster}
          scheduledTask={deleting}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </SpaceBetween>
  );
}
