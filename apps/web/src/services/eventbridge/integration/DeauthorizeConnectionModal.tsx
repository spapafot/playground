import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeauthorizeConnection } from './integration-queries';

const CONFIRMATION_TEXT = 'confirm';

interface DeauthorizeConnectionModalProps {
  name: string;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeauthorizeConnectionModal({ name, onDismiss }: DeauthorizeConnectionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deauthorization = useDeauthorizeConnection();

  function deauthorize(): void {
    deauthorization.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Connection ${name} is being deauthorized.` });
        onDismiss();
      },
      onError: (error) => reportError(error, `Failed to deauthorize connection ${name}`),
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
      EventBridge removes the authorization and the parameters of this connection. Its API
      destinations can no longer send requests until you edit the connection and enter the
      authorization again.
    </TypedConfirmationModal>
  );
}
