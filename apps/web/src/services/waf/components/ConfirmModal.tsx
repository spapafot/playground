import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { DialogError } from '../../../components/DialogError';
import type { FailureMessage } from '../../../shell/notifications';

interface ConfirmModalProps {
  title: string;
  confirmLabel: string;
  children: ReactNode;
  loading?: boolean;
  /** Why the last try failed. A flash message would stand behind the dialog. */
  error?: FailureMessage;
  onConfirm: () => void;
  onDismiss: () => void;
}

export function ConfirmModal({
  title,
  confirmLabel,
  children,
  loading = false,
  error,
  onConfirm,
  onDismiss,
}: ConfirmModalProps) {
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
      <SpaceBetween size="l">
        <div>{children}</div>
        {error && <DialogError error={error} />}
      </SpaceBetween>
    </Modal>
  );
}
