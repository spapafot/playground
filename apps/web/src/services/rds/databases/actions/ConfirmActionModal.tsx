import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';

interface ConfirmActionModalProps {
  title: string;
  confirmLabel: string;
  loading: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/** The plain "Cancel" / primary confirmation the reboot, promote and failover dialogs share. */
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
            <DoubleClickGuard>
              <Button variant="primary" loading={loading} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">{children}</SpaceBetween>
    </Modal>
  );
}
