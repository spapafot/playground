import Box from '@cloudscape-design/components/box';

import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteIntegration } from '../connections-queries';

const CONFIRMATION_TEXT = 'confirm';

interface DeleteIntegrationModalProps {
  name: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** "Delete zero-ETL integration?" (convention). */
export function DeleteIntegrationModal({
  name,
  onDismiss,
  onDeleted,
}: DeleteIntegrationModalProps) {
  const deleteIntegration = useDeleteIntegration();
  const { notify } = useNotifications();
  const reportError = useReportError();

  return (
    <TypedConfirmationModal
      visible
      title="Delete zero-ETL integration?"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type ${CONFIRMATION_TEXT}.`}
      confirmLabel="Delete"
      loading={deleteIntegration.isPending}
      onDismiss={onDismiss}
      onConfirm={() =>
        deleteIntegration.mutate(name, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully deleted zero-ETL integration ${name}.`,
            });
            onDeleted();
          },
          onError: (error) => {
            reportError(error, `Failed to delete zero-ETL integration ${name}`);
            onDismiss();
          },
        })
      }
    >
      <Box variant="p">
        Delete <b>{name}</b>? This action can&apos;t be undone.
      </Box>
    </TypedConfirmationModal>
  );
}
