import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal, { type ModalProps } from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

interface EditorModalProps {
  header: string;
  submitText: string;
  size?: ModalProps.Size;
  onSubmit: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/** The modal frame the widget and source editors share: Cancel and one primary action. */
export function EditorModal({
  header,
  submitText,
  size = 'large',
  onSubmit,
  onDismiss,
  children,
}: EditorModalProps) {
  return (
    <Modal
      visible
      size={size}
      header={header}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={onSubmit}>
              {submitText}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}
