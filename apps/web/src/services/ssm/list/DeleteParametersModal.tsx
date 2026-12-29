import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useDeleteParameters } from '../ssm-queries';

const FAILURE_HEADER = 'Failed to delete the parameters';

interface DeleteParametersModalProps {
  names: readonly string[];
  onDismiss: () => void;
  onDeleted?: () => void;
}

function successText(names: readonly string[]): string {
  return names.length === 1
    ? `Parameter ${names[0]} was deleted.`
    : `${names.length} parameters were deleted.`;
}

/** Mount it only while it is open, and keep the names in the state that opens it. */
export function DeleteParametersModal({ names, onDismiss, onDeleted }: DeleteParametersModalProps) {
  const { notify } = useNotifications();
  const deletion = useDeleteParameters();
  // After a deletion that stopped halfway only those that are still there stay in the dialog
  const [remaining, setRemaining] = useState(names);
  const failure = deletion.data?.failure;

  function confirmDelete(): void {
    deletion.mutate([...remaining], {
      // One that is gone already is what the user asked for too
      onSuccess: ({ failure }) => {
        const gone = remaining.filter((name) => !failure?.names.includes(name));
        notify({ type: 'success', content: successText(gone) });
        if (failure) {
          setRemaining(failure.names);
          return;
        }
        onDeleted?.();
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Delete parameters"
      saveLabel="Delete parameters"
      saving={deletion.isPending}
      error={
        failure
          ? { type: 'error', header: FAILURE_HEADER, content: failure.message }
          : dialogFailure(deletion.error, FAILURE_HEADER)
      }
      onSave={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">Are you sure you want to delete the parameters?</Box>
        <div>
          <Box variant="awsui-key-label">Names</Box>
          <ul>
            {remaining.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </SpaceBetween>
    </FormModal>
  );
}
