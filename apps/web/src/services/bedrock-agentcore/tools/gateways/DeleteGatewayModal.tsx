import Box from '@cloudscape-design/components/box';

import { DeleteDialog } from '../../components/DeleteDialog';
import { useDeleteGateway } from '../tools-queries';

interface DeleteGatewayModalProps {
  gatewayId: string;
  gatewayName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** The service refuses to delete a gateway that has targets, and says so in the dialog. */
export function DeleteGatewayModal({
  gatewayId,
  gatewayName,
  onDismiss,
  onDeleted,
}: DeleteGatewayModalProps) {
  return (
    <DeleteDialog
      title={`Delete ${gatewayName}?`}
      confirmationText="delete"
      fieldLabel="Type 'delete' and click Delete to delete this resource."
      deletion={useDeleteGateway()}
      variables={gatewayId}
      successText={`Gateway ${gatewayName} deleted.`}
      failureTitle={`Failed to delete gateway ${gatewayName}`}
      staysOpenOnFailure
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      <Box>
        Are you sure you want to delete <strong>{gatewayName}</strong>? Once you delete, you cannot
        restore this gateway.
      </Box>
    </DeleteDialog>
  );
}
