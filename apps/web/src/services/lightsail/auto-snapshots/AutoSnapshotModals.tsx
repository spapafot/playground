import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useSubmitOnce } from '../components/use-submit-once';
import { datedSnapshotName, resourceNameError } from '../storage/storage-format';
import { useDeleteAutoSnapshot, useKeepAutoSnapshot } from './auto-snapshots-queries';
import type { AutoSnapshotSource } from './auto-snapshots-types';

interface AutoSnapshotModalProps {
  source: AutoSnapshotSource;
  date: string;
  onDismiss: () => void;
}

/** "Keep snapshot": copies the automatic snapshot of one day to a manual one. */
export function KeepSnapshotModal({ source, date, onDismiss }: AutoSnapshotModalProps) {
  const [snapshotName, setSnapshotName] = useState(() => datedSnapshotName(source.name, date));
  const [isSubmitted, setSubmitted] = useState(false);
  const keepSnapshot = useKeepAutoSnapshot(source);
  const submitOnce = useSubmitOnce(keepSnapshot);
  const { notify } = useNotifications();
  const name = snapshotName.trim();
  const nameError = resourceNameError(name, 'snapshot');

  function save(): void {
    setSubmitted(true);
    if (nameError) return;
    submitOnce(
      { date, snapshotName: name },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Creating the snapshot ${name}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Keep snapshot"
      saveLabel="Keep snapshot"
      saving={keepSnapshot.isPending}
      onSave={save}
      onDismiss={onDismiss}
      error={dialogFailure(keepSnapshot.error, `Failed to keep the snapshot of ${date}`)}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Lightsail deletes an automatic snapshot when seven newer ones exist. This makes a manual
          snapshot from the one of {date}, which stays until you delete it.
        </Box>
        <FormField
          label="Snapshot name"
          constraintText="Letters, numbers, underscores and hyphens."
          errorText={isSubmitted ? nameError : null}
        >
          <Input value={snapshotName} onChange={({ detail }) => setSnapshotName(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

export function DeleteAutoSnapshotModal({ source, date, onDismiss }: AutoSnapshotModalProps) {
  const deleteSnapshot = useDeleteAutoSnapshot(source);
  const submitOnce = useSubmitOnce(deleteSnapshot);
  const { notify } = useNotifications();

  function confirm(): void {
    submitOnce(date, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the automatic snapshot of ${date}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={`Delete the automatic snapshot of ${date}?`}
      saveLabel="Delete"
      saving={deleteSnapshot.isPending}
      onSave={confirm}
      onDismiss={onDismiss}
      error={dialogFailure(deleteSnapshot.error, `Failed to delete the snapshot of ${date}`)}
    >
      Deleting the automatic snapshot of <strong>{date}</strong> is permanent. Manual snapshots that
      were made from it are kept.
    </FormModal>
  );
}
