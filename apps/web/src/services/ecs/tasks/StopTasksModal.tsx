import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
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
  const reportError = useReportError();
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
      onError: (error) => reportError(error, 'Failed to stop tasks'),
    });
  }

  return (
    <Modal
      visible
      header="Stop task"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={stopTasks.isPending} onClick={stop}>
              Stop
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
