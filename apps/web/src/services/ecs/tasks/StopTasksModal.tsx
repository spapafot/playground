import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useStopTasks } from '../clusters/clusters-queries';

interface StopTasksModalProps {
  cluster: string;
  taskIds: string[];
  onDismiss: () => void;
  onStopped?: () => void;
}

function formatStopped(count: number): string {
  return `Stopped ${count} task${count === 1 ? '' : 's'}.`;
}

/** Built without a capture. Mount it only while it is open. */
export function StopTasksModal({ cluster, taskIds, onDismiss, onStopped }: StopTasksModalProps) {
  const { notify } = useNotifications();
  const stopTasks = useStopTasks(cluster);

  function stop(): void {
    stopTasks.mutate(taskIds, {
      onSuccess: (result) => {
        if (result.stoppedTaskIds.length > 0) {
          notify({ type: 'success', content: formatStopped(result.stoppedTaskIds.length) });
        }
        for (const failure of result.failures) {
          notify({
            type: 'error',
            header: `Failed to stop task ${failure.taskId}`,
            content: failure.message,
          });
        }
        onStopped?.();
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Stop task"
      saveLabel="Stop"
      saving={stopTasks.isPending}
      error={dialogFailure(stopTasks.error, 'Failed to stop tasks')}
      onSave={stop}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Are you sure you want to stop the selected tasks? Stopped tasks can&apos;t be restarted.
        </Box>
        <ul aria-label="Tasks to stop">
          {taskIds.map((taskId) => (
            <li key={taskId}>
              <Box variant="code">{taskId}</Box>
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </FormModal>
  );
}
