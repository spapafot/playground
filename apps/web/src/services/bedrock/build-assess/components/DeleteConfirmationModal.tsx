import type { ReactNode } from 'react';

import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';

const CONFIRMATION_TEXT = 'delete';

interface DeleteConfirmationModalProps {
  /** For example "Delete project lc-invoices?". */
  title: string;
  children: ReactNode;
  isDeleting: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** Built without a capture: the console's typed confirmation "delete". */
export function DeleteConfirmationModal({
  title,
  children,
  isDeleting,
  onConfirm,
  onDismiss,
}: DeleteConfirmationModalProps) {
  return (
    <TypedConfirmationModal
      visible
      title={title}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={isDeleting}
      onConfirm={onConfirm}
      onDismiss={onDismiss}
    >
      {children}
    </TypedConfirmationModal>
  );
}
