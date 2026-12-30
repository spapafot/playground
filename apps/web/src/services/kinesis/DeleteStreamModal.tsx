import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../components/dialog-failure';
import { DialogError } from '../../components/DialogError';
import { TypedConfirmationModal } from '../../components/TypedConfirmationModal';
import { useNotifications } from '../../shell/notifications';
import { useDeleteDataStream } from './kinesis-queries';
import type { DataStream } from './kinesis-types';

const CONFIRMATION_TEXT = 'delete';

interface DeleteStreamModalProps {
  /** Keep it in the state that opens the dialog: a refreshed list drops the deleted row. */
  stream: Pick<DataStream, 'name' | 'consumerCount'>;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteStreamModal({ stream, onDismiss, onDeleted }: DeleteStreamModalProps) {
  const { notify } = useNotifications();
  const deletion = useDeleteDataStream();
  const { name, consumerCount } = stream;
  const failure = dialogFailure(deletion.error, `Failed to delete ${name}`);

  function confirmDelete(): void {
    deletion.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Data stream ${name} was deleted.` });
        onDeleted?.();
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete stream ${name}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type ${CONFIRMATION_TEXT} in the field and then choose Delete.`}
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <span>
          Deleting a data stream makes it unavailable to all producers and consumers. Its records
          are lost.
        </span>
        {consumerCount > 0 && (
          <Alert type="warning">
            {consumerCount === 1
              ? 'The stream has 1 consumer with enhanced fan-out, which is deleted too.'
              : `The stream has ${consumerCount} consumers with enhanced fan-out, which are deleted too.`}
          </Alert>
        )}
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
