import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { DialogError } from '../../../components/DialogError';
import type { FailureMessage } from '../../../shell/notifications';

interface ConfirmModalProps {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  loading?: boolean;
  /** Why the request failed, for a dialog that stays open then. */
  error?: FailureMessage;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** A plain confirmation for removals the console does not guard with a typed word. */
export function ConfirmModal({
  title,
  children,
  confirmLabel,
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
