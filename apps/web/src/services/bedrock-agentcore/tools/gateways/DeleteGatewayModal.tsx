import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { useDeleteGateway, useTargets } from '../tools-queries';

interface DeleteGatewayModalProps {
  gatewayId: string;
  gatewayName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * The emulator refuses to delete a gateway that still has targets (400), so the modal loads them
 * first and asks for their deletion instead.
 */
export function DeleteGatewayModal({
  gatewayId,
  gatewayName,
  onDismiss,
  onDeleted,
}: DeleteGatewayModalProps) {
  const { data: targets, isPending, error } = useTargets(gatewayId);
  const deleteGateway = useDeleteGateway();

  if (isPending || error || (targets ?? []).length > 0) {
    return (
      <Modal
        visible
        header={`Delete ${gatewayName}?`}
        closeAriaLabel="Close dialog"
        onDismiss={onDismiss}
        footer={
          <Box float="right">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
          </Box>
        }
      >
        {isPending ? (
          <StatusIndicator type="loading">Loading targets</StatusIndicator>
        ) : error ? (
          <Alert type="error" header="Failed to load targets">
            {error.message}
          </Alert>
        ) : (
          <Alert type="warning">
            This gateway has {targets?.length} {targets?.length === 1 ? 'target' : 'targets'}.
            Delete the targets of this gateway first. A gateway with targets can&apos;t be deleted.
          </Alert>
        )}
      </Modal>
    );
  }

  return (
    <DeleteResourceModal
      label="gateway"
      title="Gateway"
      name={gatewayName}
      isDeleting={deleteGateway.isPending}
      deleteResource={() => deleteGateway.mutateAsync(gatewayId)}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    />
  );
}
