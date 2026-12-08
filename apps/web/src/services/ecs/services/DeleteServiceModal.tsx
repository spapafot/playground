import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { useDeleteService } from '../clusters/clusters-queries';

interface DeleteServiceModalProps {
  cluster: string;
  serviceName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteServiceModal({
  cluster,
  serviceName,
  onDismiss,
  onDeleted,
}: DeleteServiceModalProps) {
  const { notify } = useNotifications();
  const deleteService = useDeleteService(cluster);
  const [force, setForce] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  function confirm(): void {
    setError(null);
    deleteService.mutate(
      { service: serviceName, force },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Service ${serviceName} has been deleted.` });
          onDeleted();
        },
        onError: setError,
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${serviceName}?`}
      confirmationText="delete"
      fieldLabel="To confirm deletion, type delete in the field."
      confirmLabel="Delete"
      loading={deleteService.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Deleting a service stops its tasks. Without force delete, the service is first scaled down
          to 0 tasks. Either way it drains its tasks and is removed once they have stopped.
        </Box>
        <FormField description="Delete the service even if it has not been scaled down to zero tasks.">
          <Checkbox checked={force} onChange={({ detail }) => setForce(detail.checked)}>
            Force delete
          </Checkbox>
        </FormField>
        {error && (
          <Alert type="error" header="Failed to delete service">
            {error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
