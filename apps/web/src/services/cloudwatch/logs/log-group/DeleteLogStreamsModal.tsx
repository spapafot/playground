import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteLogStreams } from '../logs-queries';

interface DeleteLogStreamsModalProps {
  logGroupName: string;
  logStreamNames: string[];
  /** Called with the names that were deleted, after the result is reported. */
  onDeleted: (deletedNames: string[]) => void;
  onDismiss: () => void;
}

function describeDeleted(deletedNames: string[]): string {
  if (deletedNames.length === 1) {
    return `Log stream ${deletedNames[0]} deleted successfully.`;
  }
  return `${deletedNames.length} log streams deleted successfully.`;
}

/** Built without a capture, like the Delete log group dialog. Mount it only while it is open. */
export function DeleteLogStreamsModal({
  logGroupName,
  logStreamNames,
  onDeleted,
  onDismiss,
}: DeleteLogStreamsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteLogStreams = useDeleteLogStreams(logGroupName);

  function confirmDelete(): void {
    deleteLogStreams.mutate(logStreamNames, {
      onSuccess: ({ succeededNames, failures }) => {
        if (succeededNames.length > 0) {
          notify({ type: 'success', content: describeDeleted(succeededNames) });
        }
        for (const failure of failures) {
          reportError(failure.error, `Failed to delete log stream ${failure.name}`);
        }
        onDeleted(succeededNames);
      },
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Delete log stream"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={deleteLogStreams.isPending} onClick={confirmDelete}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Box variant="p">Are you sure you want to delete the following log stream(s)?</Box>
      <ul>
        {logStreamNames.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </Modal>
  );
}
