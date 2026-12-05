import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteLogGroups } from '../logs-queries';

interface DeleteLogGroupsModalProps {
  logGroupNames: string[];
  /** Called with the names that were deleted, after the result is reported. */
  onDeleted: (deletedNames: string[]) => void;
  onDismiss: () => void;
}

function describeDeleted(deletedNames: string[]): string {
  if (deletedNames.length === 1) {
    return `Log group ${deletedNames[0]} deleted successfully.`;
  }
  return `${deletedNames.length} log groups deleted successfully.`;
}

/** The console's "Delete log group" dialog. Mount it only while it is open. */
export function DeleteLogGroupsModal({
  logGroupNames,
  onDeleted,
  onDismiss,
}: DeleteLogGroupsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteLogGroups = useDeleteLogGroups();

  function confirmDelete(): void {
    deleteLogGroups.mutate(logGroupNames, {
      onSuccess: ({ succeededNames, failures }) => {
        if (succeededNames.length > 0) {
          notify({ type: 'success', content: describeDeleted(succeededNames) });
        }
        for (const failure of failures) {
          reportError(failure.error, `Failed to delete log group ${failure.name}`);
        }
        onDeleted(succeededNames);
      },
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Delete log group"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={deleteLogGroups.isPending} onClick={confirmDelete}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Box variant="p">Are you sure you want to delete the following log group(s)?</Box>
      <ul>
        {logGroupNames.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </Modal>
  );
}
