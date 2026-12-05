import Box from '@cloudscape-design/components/box';

import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteProxy } from '../connections-queries';

const CONFIRMATION_TEXT = 'delete me';

interface DeleteProxyModalProps {
  name: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** "Delete <name>?" with the RDS typed confirmation (convention). */
export function DeleteProxyModal({ name, onDismiss, onDeleted }: DeleteProxyModalProps) {
  const deleteProxy = useDeleteProxy();
  const { notify } = useNotifications();
  const reportError = useReportError();

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${name}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type ${CONFIRMATION_TEXT}.`}
      confirmLabel="Delete"
      loading={deleteProxy.isPending}
      onDismiss={onDismiss}
      onConfirm={() =>
        deleteProxy.mutate(name, {
          onSuccess: () => {
            notify({ type: 'success', content: `Successfully deleted proxy ${name}.` });
            onDeleted();
          },
          onError: (error) => {
            reportError(error, `Failed to delete proxy ${name}`);
            onDismiss();
          },
        })
      }
    >
      <Box variant="p">
        Deleting the proxy closes its endpoint. Applications that connect through it lose their
        connections. The database and its secrets are kept.
      </Box>
    </TypedConfirmationModal>
  );
}
