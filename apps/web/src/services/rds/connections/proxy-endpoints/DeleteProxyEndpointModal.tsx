import Box from '@cloudscape-design/components/box';

import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteProxyEndpoint } from '../connections-queries';

const CONFIRMATION_TEXT = 'delete me';

interface DeleteProxyEndpointModalProps {
  proxyName: string;
  endpointName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** "Delete <name>?" with the RDS typed confirmation (convention). */
export function DeleteProxyEndpointModal({
  proxyName,
  endpointName,
  onDismiss,
  onDeleted,
}: DeleteProxyEndpointModalProps) {
  const deleteEndpoint = useDeleteProxyEndpoint(proxyName, endpointName);
  const { notify } = useNotifications();
  const reportError = useReportError();

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${endpointName}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type ${CONFIRMATION_TEXT}.`}
      confirmLabel="Delete"
      loading={deleteEndpoint.isPending}
      onDismiss={onDismiss}
      onConfirm={() =>
        deleteEndpoint.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully deleted proxy endpoint ${endpointName}.`,
            });
            onDeleted();
          },
          onError: (error) => {
            reportError(error, `Failed to delete proxy endpoint ${endpointName}`);
            onDismiss();
          },
        })
      }
    >
      <Box variant="p">
        Applications that connect through this endpoint lose their connections. The proxy{' '}
        {proxyName} and its other endpoints are kept.
      </Box>
    </TypedConfirmationModal>
  );
}
