import Box from '@cloudscape-design/components/box';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useRollBack } from '../cloudformation-queries';
import { type StackDialogProps, useClientRequestToken } from './stack-dialog';

export function RollBackModal({ stack, onDismiss, onStarted }: StackDialogProps) {
  const { notify } = useNotifications();
  const rollBack = useRollBack(stack.id);
  const clientRequestToken = useClientRequestToken();

  function confirm(): void {
    rollBack.mutate(clientRequestToken, {
      onSuccess: () => {
        notify({ type: 'info', content: `Rollback initiated for ${stack.id}` });
        onStarted?.();
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Roll back stack?"
      saving={rollBack.isPending}
      saveLabel="Roll back"
      error={dialogFailure(rollBack.error, 'Failed to roll back the stack')}
      onSave={confirm}
      onDismiss={() => {
        if (!rollBack.isPending) onDismiss();
      }}
    >
      <Box>
        {stack.status === 'CREATE_FAILED' ? (
          <>
            CloudFormation deletes the resources that <b>{stack.name}</b> has so far. After that,
            the stack can only be deleted.
          </>
        ) : (
          <>
            CloudFormation takes <b>{stack.name}</b> back to the state before the update that
            failed.
          </>
        )}
      </Box>
    </FormModal>
  );
}
