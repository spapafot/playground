import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal, { type ModalProps } from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';

interface ActionModalProps {
  header: string;
  /** The primary button, for example "Save" or "Detach". */
  confirmLabel: string;
  /** "Cancel" unless the action itself is a cancellation. */
  dismissLabel?: string;
  loading: boolean;
  confirmDisabled?: boolean;
  /** For content that needs more width than a form, such as a table. */
  size?: ModalProps['size'];
  /** Why the last attempt failed, for dialogs that stay open for another one. */
  error?: ApiError | null;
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
  dismissLabel = 'Cancel',
  loading,
  confirmDisabled = false,
  size,
  error,
  onConfirm,
  onDismiss,
  children,
}: ActionModalProps) {
  return (
    <Modal
      visible
      header={header}
      size={size}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              {dismissLabel}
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
      <SpaceBetween size="m">
        {error && <Alert type="error">{error.message}</Alert>}
        <div>{children}</div>
      </SpaceBetween>
    </Modal>
  );
}
