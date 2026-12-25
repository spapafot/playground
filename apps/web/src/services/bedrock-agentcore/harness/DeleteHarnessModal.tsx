import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { managedMemoryId } from './harness-format';
import { useDeleteHarness, useHarness } from './harness-queries';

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
  const query = useHarness(harness.id);
  // The harness can have got another memory since the page behind the dialog read it
  const memoryId = managedMemoryId(freshData(query)?.memory);
  const [withManagedMemory, setWithManagedMemory] = useState(false);

  function confirmDelete(): void {
    deleteHarness.mutate(
      { id: harness.id, withManagedMemory },
      {
        onSuccess: () => {
          const isKept = memoryId && !withManagedMemory;
          const kept = isKept ? ` The memory ${memoryId} stays, with everything in it.` : '';
          notify({ type: 'success', content: `Harness ${harness.name} deleted.${kept}` });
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
        {memoryId && (
          <Checkbox
            checked={withManagedMemory}
            description={`The service made the memory ${memoryId} for this harness. It stays, with everything in it, unless you delete it too.`}
            onChange={({ detail }) => setWithManagedMemory(detail.checked)}
          >
            Also delete the managed memory
          </Checkbox>
        )}
        {!query.isFetchedAfterMount && (
          <StatusIndicator type="loading">Loading the memory of the harness</StatusIndicator>
        )}
        {query.error && (
          <Box color="text-body-secondary">
            The memory of the harness could not be read. A managed memory stays when you delete the
            harness.
          </Box>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
