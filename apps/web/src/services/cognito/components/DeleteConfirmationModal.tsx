import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

interface DeleteConfirmationModalProps {
  title: string;
  children: ReactNode;
  loading: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** A plain "Cancel" / "Delete" confirmation, for deletes the console does not guard with typing. */
export function DeleteConfirmationModal({
  title,
  children,
  loading,
  confirmLabel = 'Delete',
  onConfirm,
  onDismiss,
}: DeleteConfirmationModalProps) {
  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={loading} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}
