import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteAlarms } from './alarms-queries';

interface DeleteAlarmsModalProps {
  alarmNames: string[];
  /** Called with the names that were deleted, after the result is reported. */
  onDeleted: (deletedNames: string[]) => void;
  onDismiss: () => void;
}

function describeDeleted(deletedNames: string[]): string {
  if (deletedNames.length === 1) {
    return `Successfully deleted alarm ${deletedNames[0]}.`;
  }
  return `Successfully deleted ${deletedNames.length} alarms.`;
}

/** Delete alarm(s) confirmation (built without a capture). Mount it only while it is open. */
export function DeleteAlarmsModal({ alarmNames, onDeleted, onDismiss }: DeleteAlarmsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteAlarms = useDeleteAlarms();

  function confirmDelete(): void {
    deleteAlarms.mutate(alarmNames, {
      onSuccess: ({ succeededNames, failures }) => {
        if (succeededNames.length > 0) {
          notify({ type: 'success', content: describeDeleted(succeededNames) });
        }
        for (const failure of failures) {
          reportError(failure.error, `Failed to delete alarm ${failure.name}`);
        }
        onDeleted(succeededNames);
      },
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={alarmNames.length === 1 ? 'Delete alarm' : 'Delete alarms'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={deleteAlarms.isPending} onClick={confirmDelete}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Box variant="p">Are you sure you want to delete the following alarm(s)?</Box>
      <ul>
        {alarmNames.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </Modal>
  );
}
