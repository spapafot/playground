import Box from '@cloudscape-design/components/box';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useCancelUpdate } from '../cloudformation-queries';
import { type StackDialogProps, useClientRequestToken } from './stack-dialog';

export function CancelUpdateModal({ stack, onDismiss, onStarted }: StackDialogProps) {
  const { notify } = useNotifications();
  const cancelUpdate = useCancelUpdate(stack.id);
  const clientRequestToken = useClientRequestToken();

  function confirm(): void {
    cancelUpdate.mutate(clientRequestToken, {
      onSuccess: () => {
        notify({ type: 'info', content: `Cancel update initiated for ${stack.id}` });
        onStarted?.();
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Cancel update stack?"
      saving={cancelUpdate.isPending}
      saveLabel="Cancel update"
      error={dialogFailure(cancelUpdate.error, 'Failed to cancel the update')}
      onSave={confirm}
      onDismiss={() => {
        if (!cancelUpdate.isPending) onDismiss();
      }}
    >
      <Box>
        CloudFormation stops the update of <b>{stack.name}</b> and rolls the stack back to its last
        state. An update with the option Disable rollback stops as it is instead, in the status
        UPDATE_FAILED.
      </Box>
    </FormModal>
  );
}
