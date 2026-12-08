import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { ecsPaths } from '../ecs-paths';
import { useDeleteCluster } from './clusters-queries';

interface DeleteClusterModalProps {
  clusterName: string;
  onDismiss: () => void;
}

/**
 * Built without a capture. The emulator refuses a cluster with active services or tasks (409);
 * its message shows in the dialog. Mount it only while it is open.
 */
export function DeleteClusterModal({ clusterName, onDismiss }: DeleteClusterModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const deleteCluster = useDeleteCluster();
  const [error, setError] = useState<ApiError | null>(null);

  function confirm(): void {
    setError(null);
    deleteCluster.mutate(clusterName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Cluster ${clusterName} has been deleted.` });
        navigate(ecsPaths.clusters);
      },
      onError: setError,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${clusterName}?`}
      confirmationText="delete"
      fieldLabel="To confirm deletion, type delete in the field."
      confirmLabel="Delete"
      loading={deleteCluster.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Deleting a cluster is permanent. A cluster that still has active services or running tasks
          can&apos;t be deleted.
        </Box>
        {error && (
          <Alert type="error" header="Failed to delete cluster">
            {error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
