import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

interface ConfirmActionModalProps {
  title: string;
  /** The primary button, named after the action, for example "Promote canary". */
  confirmLabel: string;
  loading: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/** A plain confirmation for a stage change that is not a deletion. */
export function ConfirmActionModal({
  title,
  confirmLabel,
  loading,
  onConfirm,
  onDismiss,
  children,
}: ConfirmActionModalProps) {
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
