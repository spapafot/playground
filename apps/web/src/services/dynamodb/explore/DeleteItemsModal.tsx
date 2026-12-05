import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteItems } from '../dynamodb-queries';
import type { Item } from '../dynamodb-types';

interface DeleteItemsModalProps {
  tableName: string;
  /** Primary keys of the items to delete. */
  keys: Item[];
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Mount only while open. */
export function DeleteItemsModal({ tableName, keys, onDismiss, onDeleted }: DeleteItemsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteItems = useDeleteItems(tableName);

  function confirmDelete(): void {
    deleteItems.mutate(keys, {
      onSuccess: (deletedCount) => {
        notify({ type: 'success', content: `${deletedCount} item(s) deleted` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete items'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Delete items?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={deleteItems.isPending} onClick={confirmDelete}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Delete {keys.length} item(s) from <b>{tableName}</b>? You can&apos;t undo this action.
    </Modal>
  );
}
