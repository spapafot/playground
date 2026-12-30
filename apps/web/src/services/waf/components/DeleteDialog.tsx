import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';

const CONFIRMATION_TEXT = 'delete';

interface DeleteDialogProps<Variables> {
  /** As the console writes it in a sentence, for example "IP set". */
  resourceType: string;
  name: string;
  deletion: Pick<UseMutationResult<void, ApiError, Variables>, 'mutate' | 'isPending' | 'error'>;
  variables: Variables;
  /** Why it can't be deleted now, or what else the user should know. */
  children?: ReactNode;
  isBlocked?: boolean;
  onDismiss: () => void;
  onDeleted?: () => void;
}

/**
 * The console's dialog for everything that WAF can delete. A refusal stays in the dialog. Keep the
 * resource in the state that opens it: a refreshed list drops the deleted row.
 */
export function DeleteDialog<Variables>({
  resourceType,
  name,
  deletion,
  variables,
  children,
  isBlocked = false,
  onDismiss,
  onDeleted,
}: DeleteDialogProps<Variables>) {
  const { notify } = useNotifications();
  const failure = dialogFailure(deletion.error, `Failed to delete ${name}`);

  function confirmDelete(): void {
    deletion.mutate(variables, {
      onSuccess: () => {
        notify({ type: 'success', content: `${resourceType} ${name} was deleted.` });
        onDeleted?.();
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${name}`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field`}
      confirmLabel="Delete"
      confirmDisabled={isBlocked}
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Alert type="warning">
          Are you sure you want to delete the {resourceType} {name}? This will delete the selected{' '}
          {resourceType}. Deleting the {resourceType} cannot be undone.
        </Alert>
        {children}
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
