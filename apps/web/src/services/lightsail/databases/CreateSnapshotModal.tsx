import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { defaultSnapshotName, resourceNameError } from './databases-format';
import { useCreateDatabaseSnapshot } from './databases-queries';

interface CreateSnapshotModalProps {
  databaseName: string;
  onClose: () => void;
}

/** "Create snapshot" of the Snapshots & backups tab (built without a capture). */
export function CreateSnapshotModal({ databaseName, onClose }: CreateSnapshotModalProps) {
  const [snapshotName, setSnapshotName] = useState(() => defaultSnapshotName(databaseName));
  const [isSubmitted, setSubmitted] = useState(false);
  const createSnapshot = useCreateDatabaseSnapshot();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const name = snapshotName.trim();
  const error = resourceNameError(name, 'snapshot');

  function create(): void {
    setSubmitted(true);
    if (error) return;
    createSnapshot.mutate(
      { databaseName, snapshotName: name },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Started creating snapshot ${name}.` });
          onClose();
        },
        onError: (failure) => reportError(failure, `Failed to create snapshot ${name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Create snapshot"
      onDismiss={onClose}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onClose}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={createSnapshot.isPending} onClick={create}>
                Create snapshot
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="Snapshot name"
        description="A snapshot is a copy of the database that you can create a new database from."
        errorText={isSubmitted ? error : null}
      >
        <Input value={snapshotName} onChange={({ detail }) => setSnapshotName(detail.value)} />
      </FormField>
    </Modal>
  );
}
