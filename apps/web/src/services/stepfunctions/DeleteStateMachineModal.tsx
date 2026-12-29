import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../shell/notifications';
import { useDeleteStateMachine } from './stepfunctions-queries';

interface DeleteStateMachineModalProps {
  name: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Mount it only while it is open, with the name in the state that opens it. */
export function DeleteStateMachineModal({
  name,
  onDismiss,
  onDeleted,
}: DeleteStateMachineModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deletion = useDeleteStateMachine();

  function confirmDelete(): void {
    deletion.mutate(name, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `State machine ${name} is being deleted. It goes away once its running executions have ended.`,
        });
        onDeleted?.();
      },
      onError: (error) => reportError(error, 'Failed to delete state machine'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete state machine"
      confirmationText={name}
      fieldLabel={`To confirm deletion, please type ${name} in the text field.`}
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <div>
          Permanently delete state machine <b>{name}</b>? You can&apos;t undo this action.
        </div>
        <Alert type="warning">
          All executions associated with this State machine will be deleted.
        </Alert>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
