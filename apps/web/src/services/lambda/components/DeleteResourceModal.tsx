import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from './ConfirmModal';

interface DeleteResourceModalProps<Key> {
  /** "layer version", "capacity provider", ... */
  resourceType: string;
  name: string;
  /** What the delete request takes. */
  resourceKey: Key;
  mutation: UseMutationResult<unknown, ApiError, Key>;
  children?: ReactNode;
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Asks before one resource is deleted and reports the result. */
export function DeleteResourceModal<Key>({
  resourceType,
  name,
  resourceKey,
  mutation,
  children,
  onDismiss,
  onDeleted,
}: DeleteResourceModalProps<Key>) {
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    mutation.mutate(resourceKey, {
      onSuccess: () => {
        notify({ type: 'success', content: `The ${resourceType} ${name} was deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, `Failed to delete the ${resourceType} ${name}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmModal
      title={`Delete ${resourceType}`}
      confirmLabel="Delete"
      loading={mutation.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      {children ?? (
        <>
          Permanently delete the {resourceType} <b>{name}</b>? You can&apos;t undo this action.
        </>
      )}
    </ConfirmModal>
  );
}
