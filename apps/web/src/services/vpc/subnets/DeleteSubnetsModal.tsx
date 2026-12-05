import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteSubnets } from './subnets-queries';
import type { SubnetSummary } from './subnet-types';

const CONFIRMATION_TEXT = 'delete';

interface DeleteSubnetsModalProps {
  subnets: readonly Pick<SubnetSummary, 'subnetId' | 'name'>[];
  onDismiss: () => void;
  /** Called with the IDs of the subnets that were deleted. */
  onDeleted: (subnetIds: string[]) => void;
}

/**
 * "Delete subnet"; mount it only while it is open. Subnets that cannot be deleted (instances,
 * interfaces or a NAT gateway answer DependencyViolation) keep the dialog open with the reason.
 */
export function DeleteSubnetsModal({ subnets, onDismiss, onDeleted }: DeleteSubnetsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteSubnets = useDeleteSubnets();
  const [failures, setFailures] = useState<{ item: string; error: ApiError }[]>([]);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const remaining = subnets.filter((subnet) => !deletedIds.includes(subnet.subnetId));

  function confirmDelete(): void {
    deleteSubnets.mutate(
      remaining.map((subnet) => subnet.subnetId),
      {
        onSuccess: ({ succeeded, failures: failed }) => {
          if (succeeded.length > 0) {
            notify({
              type: 'success',
              content:
                succeeded.length === 1
                  ? `Successfully deleted subnet ${succeeded[0]}`
                  : `Successfully deleted ${succeeded.length} subnets`,
            });
            setDeletedIds((current) => [...current, ...succeeded]);
            onDeleted(succeeded);
          }
          setFailures(failed);
          if (failed.length === 0) onDismiss();
        },
        onError: (error) => {
          reportError(error, 'Failed to delete subnets');
          onDismiss();
        },
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete subnet"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field:`}
      confirmLabel="Delete"
      loading={deleteSubnets.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">Are you sure that you want to delete the following subnets?</Box>
        <ul>
          {remaining.map((subnet) => (
            <li key={subnet.subnetId}>
              <b>{subnet.subnetId}</b>
              {subnet.name ? ` - ${subnet.name}` : ''}
            </li>
          ))}
        </ul>
        {failures.map(({ item, error }) => (
          <Alert key={item} type="error" header={`Failed to delete subnet ${item}`}>
            {error.message}
          </Alert>
        ))}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
