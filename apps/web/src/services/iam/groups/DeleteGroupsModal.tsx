import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteGroups } from '../iam-queries';

const BATCH_CONFIRMATION_TEXT = 'delete';

interface DeleteGroupsModalProps {
  groupNames: string[];
  onDismiss: () => void;
  onDeleted: (groupNames: string[]) => void;
}

/** Built without a capture, from the captured role and user dialogs. Mount it while open. */
export function DeleteGroupsModal({ groupNames, onDismiss, onDeleted }: DeleteGroupsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteGroups = useDeleteGroups();
  const [firstGroupName] = groupNames;
  const isSingle = groupNames.length === 1 && firstGroupName !== undefined;
  const confirmationText = isSingle ? firstGroupName : BATCH_CONFIRMATION_TEXT;

  function confirmDelete(): void {
    deleteGroups.mutate(groupNames, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          const subject = succeeded.length === 1 ? `User group ${succeeded[0]}` : 'User groups';
          notify({ type: 'success', content: `${subject} deleted.` });
          onDeleted(succeeded);
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to delete user group ${item}`);
        }
      },
      onError: (error) => reportError(error, 'Failed to delete user groups'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={isSingle ? `Delete ${firstGroupName}?` : `Delete ${groupNames.length} user groups?`}
      confirmationText={confirmationText}
      fieldLabel={
        isSingle
          ? 'To confirm deletion, enter the user group name in the text input field.'
          : `To confirm deletion, enter "${BATCH_CONFIRMATION_TEXT}" in the text input field.`
      }
      confirmLabel="Delete"
      loading={deleteGroups.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {isSingle ? (
        <>
          Delete <b>{firstGroupName}</b> permanently?
        </>
      ) : (
        `Delete ${groupNames.join(', ')} permanently?`
      )}{' '}
      Its users are removed from the group and its policies are detached. This action cannot be
      undone.
    </TypedConfirmationModal>
  );
}
