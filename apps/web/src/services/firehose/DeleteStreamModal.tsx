import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../components/dialog-failure';
import { DialogError } from '../../components/DialogError';
import { TypedConfirmationModal } from '../../components/TypedConfirmationModal';
import { useNotifications } from '../../shell/notifications';
import { useDeleteFirehoseStream } from './firehose-queries';

interface DeleteStreamModalProps {
  /** Keep it in the state that opens the dialog: a refreshed list drops the deleted row. */
  name: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteStreamModal({ name, onDismiss, onDeleted }: DeleteStreamModalProps) {
  const { notify } = useNotifications();
  const deletion = useDeleteFirehoseStream();
  const failure = dialogFailure(deletion.error, `Failed to delete ${name}`);

  function confirmDelete(): void {
    deletion.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Firehose stream ${name} is being deleted.` });
        onDeleted?.();
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${name}?`}
      confirmationText={name}
      fieldLabel="To confirm deletion, type the Firehose stream name in the field and then choose Delete."
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <span>
          Deleting a Firehose stream makes it unavailable to all producers and consumers. Records
          that were not delivered yet are lost.
        </span>
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
