import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal, { type ModalProps } from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

interface FormModalProps {
  header: string;
  saving: boolean;
  onSave: () => void;
  onDismiss: () => void;
  children: ReactNode;
  saveLabel?: string;
  size?: ModalProps.Size;
}

/** A modal with the console's "Cancel" and primary "Save" footer. */
export function FormModal({
  header,
  saving,
  onSave,
  onDismiss,
  children,
  saveLabel = 'Save changes',
  size,
}: FormModalProps) {
  return (
    <Modal
      visible
      size={size}
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={onSave}>
              {saveLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}
