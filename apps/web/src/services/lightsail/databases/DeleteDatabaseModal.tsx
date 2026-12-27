import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  deletedMessage,
  finalSnapshotError,
  initialFinalSnapshot,
  toDeleteOptions,
} from './database-actions';
import { useDeleteDatabase } from './databases-queries';
import { FinalSnapshotField } from './FinalSnapshotField';

interface DeleteDatabaseModalProps {
  databaseName: string;
  onClose: () => void;
}

/** The card menu's Delete (built without a capture), with the same final snapshot choice. */
export function DeleteDatabaseModal({ databaseName, onClose }: DeleteDatabaseModalProps) {
  const [finalSnapshot, setFinalSnapshot] = useState(() => initialFinalSnapshot(databaseName));
  const [isSubmitted, setSubmitted] = useState(false);
  const deleteDatabase = useDeleteDatabase();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    setSubmitted(true);
    if (finalSnapshotError(finalSnapshot)) return;
    deleteDatabase.mutate(
      { name: databaseName, options: toDeleteOptions(finalSnapshot) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: deletedMessage(databaseName, finalSnapshot) });
          onClose();
        },
        onError: (error) => reportError(error, `Failed to delete database ${databaseName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={`Delete database ${databaseName}?`}
      onDismiss={onClose}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onClose}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteDatabase.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Deleting <strong>{databaseName}</strong> is permanent and cannot be undone.
        </Box>
        <FinalSnapshotField
          value={finalSnapshot}
          onChange={setFinalSnapshot}
          errorText={isSubmitted ? finalSnapshotError(finalSnapshot) : null}
        />
      </SpaceBetween>
    </Modal>
  );
}
