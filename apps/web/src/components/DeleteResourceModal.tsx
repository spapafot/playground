import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../api/client';
import { useNotifications, useReportError } from '../shell/notifications';
import { TypedConfirmationModal } from './TypedConfirmationModal';

const CONFIRMATION_TEXT = 'delete';

export interface DeleteResourceModalProps<Variables> {
  /** In lower case and singular, for example "pipe". */
  resourceType: string;
  name: string;
  deletion: Pick<UseMutationResult<void, ApiError, Variables>, 'mutate' | 'isPending'>;
  /** What the deletion is called with, usually the name or the ARN. */
  variables: Variables;
  onDismiss: () => void;
  onDeleted?: () => void;
  /** What else is lost with the resource. */
  children?: ReactNode;
}

/**
 * The typed confirmation for deleting one resource, with its success and error messages. Mount it
 * only while it is open, and keep the resource in the state that opens it: the refreshed list
 * drops the deleted row, so a dialog that depends on the selection would unmount too early.
 */
export function DeleteResourceModal<Variables>({
  resourceType,
  name,
  deletion,
  variables,
  onDismiss,
  onDeleted,
  children,
}: DeleteResourceModalProps<Variables>) {
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirmDelete(): void {
    deletion.mutate(variables, {
      onSuccess: () => {
        const label = `${resourceType.charAt(0).toUpperCase()}${resourceType.slice(1)}`;
        notify({ type: 'success', content: `${label} ${name} was deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, `Failed to delete ${resourceType}`),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${resourceType}`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete {resourceType} <b>{name}</b>? {children} You can&apos;t undo this action.
    </TypedConfirmationModal>
  );
}
