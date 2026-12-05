import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

interface ActionModalProps {
  header: string;
  /** The primary button, for example "Save" or "Detach". */
  confirmLabel: string;
  loading: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/**
 * The dialog of the Network & Security actions: content, then "Cancel" and the primary button.
 * Mount it only while it is open.
 */
export function ActionModal({
  header,
  confirmLabel,
  loading,
  confirmDisabled = false,
  onConfirm,
  onDismiss,
  children,
}: ActionModalProps) {
  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={loading}
              disabled={confirmDisabled}
              onClick={onConfirm}
            >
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
