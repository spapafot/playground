import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { useDeauthorizeConnection } from './integration-queries';

const CONFIRMATION_TEXT = 'confirm';

interface DeauthorizeConnectionModalProps {
  name: string;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeauthorizeConnectionModal({ name, onDismiss }: DeauthorizeConnectionModalProps) {
  const { notify } = useNotifications();
  const deauthorization = useDeauthorizeConnection();
  const failure = dialogFailure(deauthorization.error, `Failed to deauthorize connection ${name}`);

  function deauthorize(): void {
    deauthorization.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Connection ${name} is being deauthorized.` });
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Deauthorize ${name}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deauthorization, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Deauthorize"
      loading={deauthorization.isPending}
      onConfirm={deauthorize}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <div>
          EventBridge removes the authorization and the parameters of this connection. Its API
          destinations can no longer send requests until you edit the connection and enter the
          authorization again.
        </div>
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
