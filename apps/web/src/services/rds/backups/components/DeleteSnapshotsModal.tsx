import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteSnapshots } from '../backups-queries';
import type { Snapshot } from '../backups-types';

export const DELETE_CONFIRMATION_TEXT = 'delete me';
export const DELETE_CONFIRMATION_LABEL = `To confirm deletion, type "${DELETE_CONFIRMATION_TEXT}" into the field.`;

interface DeleteSnapshotsModalProps {
  snapshots: readonly Snapshot[];
  onDismiss: () => void;
  /** Called once RDS accepted every delete. */
  onDeleted?: () => void;
}

/** The typed "delete me" dialog for one or more snapshots (convention). Mount it while open. */
export function DeleteSnapshotsModal({
  snapshots,
  onDismiss,
  onDeleted,
}: DeleteSnapshotsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteSnapshots = useDeleteSnapshots();
  const single = snapshots.length === 1 ? snapshots[0] : undefined;
  const subject = single ? `snapshot ${single.id}` : `${snapshots.length} snapshots`;

  function confirm(): void {
    deleteSnapshots.mutate(
      snapshots.map(({ kind, id }) => ({ kind, id })),
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully deleted ${subject}.` });
          onDismiss();
          onDeleted?.();
        },
        onError: (error) => reportError(error, `Failed to delete ${subject}`),
      },
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={single ? 'Delete snapshot?' : `Delete ${snapshots.length} snapshots?`}
      confirmationText={DELETE_CONFIRMATION_TEXT}
      fieldLabel={DELETE_CONFIRMATION_LABEL}
      confirmLabel="Delete"
      loading={deleteSnapshots.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="xs">
        <Box variant="span">The following snapshots will be permanently deleted:</Box>
        <ul>
          {snapshots.map((snapshot) => (
            <li key={`${snapshot.kind}:${snapshot.id}`}>
              <Box variant="strong">{snapshot.id}</Box>
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
