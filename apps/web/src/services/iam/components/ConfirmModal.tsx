import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { DialogError } from '../../../components/DialogError';
import type { FailureMessage } from '../../../shell/notifications';

interface ConfirmModalProps {
  /** Disables the primary button, for a form that is not complete. */
  disabled?: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  loading?: boolean;
  /** Why the last try failed. A flash message would stand behind the dialog. */
  error?: FailureMessage;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** A plain confirmation, or a small form with Cancel and one primary button. */
export function ConfirmModal({
  title,
  children,
  confirmLabel,
  loading = false,
  disabled = false,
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
            <Button variant="primary" loading={loading} disabled={disabled} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {error ? (
        <SpaceBetween size="l">
          <div>{children}</div>
          <DialogError error={error} />
        </SpaceBetween>
      ) : (
        children
      )}
    </Modal>
  );
}
