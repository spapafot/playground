import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useDeleteParameters } from '../ssm-queries';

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

  function confirmDelete(): void {
    deletion.mutate([...names], {
      // One that is gone already is what the user asked for too
      onSuccess: () => {
        notify({ type: 'success', content: successText(names) });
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
      error={dialogFailure(deletion.error, 'Failed to delete the parameters')}
      onSave={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">Are you sure you want to delete the parameters?</Box>
        <div>
          <Box variant="awsui-key-label">Names</Box>
          <ul>
            {names.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </SpaceBetween>
    </FormModal>
  );
}
