import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { iamPaths } from '../iam-paths';
import { useRenameGroup } from '../iam-queries';
import { validateGroupName } from './CreateGroupPage';

const HTTP_CONFLICT = 409;
const NAME_CONSTRAINT = "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters.";

interface EditGroupModalProps {
  groupName: string;
  onDismiss: () => void;
}

/** The Summary "Edit" of a user group: renames it (built without a capture). */
export function EditGroupModal({ groupName, onDismiss }: EditGroupModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const renameGroup = useRenameGroup(groupName);
  const [newGroupName, setNewGroupName] = useState(groupName);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [rejection, setRejection] = useState<{ name: string; message: string } | null>(null);
  const trimmedName = newGroupName.trim();
  const nameError =
    rejection?.name === trimmedName
      ? rejection.message
      : isSubmitted
        ? validateGroupName(newGroupName)
        : undefined;

  function save(): void {
    setIsSubmitted(true);
    if (validateGroupName(newGroupName) !== undefined) return;
    renameGroup.mutate(trimmedName, {
      onSuccess: () => {
        notify({ type: 'success', content: `User group ${trimmedName} updated.` });
        navigate(iamPaths.group(trimmedName), { replace: true });
      },
      onError: (error: ApiError) => {
        if (error.status === HTTP_CONFLICT) {
          setRejection({ name: trimmedName, message: error.message });
        }
      },
    });
  }

  return (
    <ConfirmModal
      title="Edit user group"
      confirmLabel="Save changes"
      loading={renameGroup.isPending}
      error={
        renameGroup.error?.status === HTTP_CONFLICT
          ? undefined
          : dialogFailure(renameGroup.error, 'Failed to update the user group')
      }
      disabled={trimmedName === groupName}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <FormField
        label="User group name"
        description="Members and policies stay with the group under its new name."
        constraintText={NAME_CONSTRAINT}
        errorText={nameError}
      >
        <Input
          value={newGroupName}
          ariaLabel="User group name"
          onChange={({ detail }) => setNewGroupName(detail.value)}
        />
      </FormField>
    </ConfirmModal>
  );
}
