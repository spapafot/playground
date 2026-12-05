import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useRemoveUserFromGroup } from '../users-groups-queries';
import { ConfirmActionModal } from './ConfirmActionModal';

interface RemoveFromGroupModalProps {
  poolId: string;
  groupName: string;
  userName: string;
  /** How the messages name the user: the email of an email pool, otherwise the user name. */
  userLabel: string;
  onDismiss: () => void;
  onRemoved: () => void;
}

/** "Remove user from group", confirmed first. Mount it while it is open. */
export function RemoveFromGroupModal({
  poolId,
  groupName,
  userName,
  userLabel,
  onDismiss,
  onRemoved,
}: RemoveFromGroupModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const removeUser = useRemoveUserFromGroup(poolId);

  function remove(): void {
    removeUser.mutate(
      { groupName, userName },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `User ${userLabel} removed from group ${groupName}.`,
          });
          onRemoved();
        },
        onError: (error) => reportError(error, `Failed to remove user ${userLabel} from the group`),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <ConfirmActionModal
      header="Remove user from group?"
      confirmLabel="Remove"
      loading={removeUser.isPending}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      Remove user <b>{userLabel}</b> from group <b>{groupName}</b>? Tokens issued after this no
      longer list the group.
    </ConfirmActionModal>
  );
}
