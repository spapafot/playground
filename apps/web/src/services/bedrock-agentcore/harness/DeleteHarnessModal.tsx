import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteHarness } from './harness-queries';

const CONFIRMATION_TEXT = 'delete';

interface DeleteHarnessModalProps {
  harness: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteHarnessModal({ harness, onDismiss, onDeleted }: DeleteHarnessModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteHarness = useDeleteHarness();
  const [withManagedMemory, setWithManagedMemory] = useState(false);

  function confirmDelete(): void {
    deleteHarness.mutate(
      { id: harness.id, withManagedMemory },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Harness ${harness.name} deleted.` });
          onDeleted();
        },
        onError: (error) => {
          reportError(error, `Failed to delete harness ${harness.name}`);
          onDismiss();
        },
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${harness.name}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteHarness.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <span>
          Delete the harness <b>{harness.name}</b> and all its versions? You can&apos;t undo this
          action.
        </span>
        <Checkbox
          checked={withManagedMemory}
          description="The memory that the service created for this harness, with everything in it."
          onChange={({ detail }) => setWithManagedMemory(detail.checked)}
        >
          Also delete the managed memory
        </Checkbox>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
