import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { useDeleteGroup } from '../users-groups-queries';

interface DeleteGroupModalProps {
  poolId: string;
  groupName: string;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it while it is open. */
export function DeleteGroupModal({
  poolId,
  groupName,
  onDismiss,
  onDeleted,
}: DeleteGroupModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteGroup = useDeleteGroup(poolId);

  function confirmDelete(): void {
    deleteGroup.mutate(groupName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Group ${groupName} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete group ${groupName}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmActionModal
      header="Delete group?"
      confirmLabel="Delete"
      loading={deleteGroup.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete group <b>{groupName}</b> permanently? Its users stay in the user pool but are no longer
      members of the group. This action cannot be undone.
    </ConfirmActionModal>
  );
}
