import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

interface ConfirmDeleteModalProps {
  title: string;
  children: ReactNode;
  loading: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

/**
 * Simple delete confirmation for resources, methods and stages. Built without a capture;
 * the console confirms these with a plain dialog rather than a typed word.
 */
export function ConfirmDeleteModal({
  title,
  children,
  loading,
  onConfirm,
  onDismiss,
}: ConfirmDeleteModalProps) {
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
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}
