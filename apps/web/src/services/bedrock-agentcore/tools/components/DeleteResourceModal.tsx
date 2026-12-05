import type { ReactNode } from 'react';

import type { ApiError } from '../../../../api/client';
import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../../shell/notifications';

const CONFIRMATION_TEXT = 'delete';

interface DeleteResourceModalProps {
  /** Lower case, for example "browser profile". */
  label: string;
  /** Sentence case, for example "Browser profile". */
  title: string;
  name: string;
  isDeleting: boolean;
  deleteResource: () => Promise<unknown>;
  onDismiss: () => void;
  onDeleted: () => void;
  /** Replaces the default message, for example to say why Delete is not possible yet. */
  children?: ReactNode;
}

/**
 * Built without a capture: the console's typed confirmation "delete" for one resource. Mount it
 * only while it is open.
 */
export function DeleteResourceModal({
  label,
  title,
  name,
  isDeleting,
  deleteResource,
  onDismiss,
  onDeleted,
  children,
}: DeleteResourceModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();

  async function confirmDelete(): Promise<void> {
    try {
      await deleteResource();
    } catch (error) {
      reportError(error as ApiError, `Failed to delete ${label} ${name}`);
      onDismiss();
      return;
    }
    notify({ type: 'success', content: `${title} ${name} deleted.` });
    onDeleted();
    onDismiss();
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${name}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={isDeleting}
      onConfirm={() => void confirmDelete()}
      onDismiss={onDismiss}
    >
      {children ?? (
        <>
          Delete the {label} <b>{name}</b>? You can&apos;t undo this action.
        </>
      )}
    </TypedConfirmationModal>
  );
}
