import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal, { type ModalProps } from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useEffect, useRef, type ReactNode, type Ref } from 'react';

import type { FailureMessage } from '../../../shell/notifications';

interface FormModalProps {
  header: string;
  saving: boolean;
  onSave: () => void;
  onDismiss: () => void;
  children: ReactNode;
  saveLabel?: string;
  saveDisabled?: boolean;
  size?: ModalProps.Size;
  /** Why the last save failed. A flash message would stand behind the dialog. */
  error?: FailureMessage;
  /** Around the fields, for focusInvalidField when the API refuses one of them. */
  fieldsRef?: Ref<HTMLDivElement>;
}

/** Comes into view by itself, because the dialog can be longer than the window. */
function SaveError({ error }: { error: FailureMessage }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, [error.content]);
  return (
    <div ref={ref} role="alert">
      <Alert type={error.type} header={error.header}>
        {error.content}
      </Alert>
    </div>
  );
}

/** A modal with the console's "Cancel" and primary "Save" footer. */
export function FormModal({
  header,
  saving,
  onSave,
  onDismiss,
  children,
  saveLabel = 'Save changes',
  saveDisabled,
  size,
  error,
  fieldsRef,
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
            <Button variant="primary" disabled={saveDisabled} loading={saving} onClick={onSave}>
              {saveLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <div ref={fieldsRef}>{children}</div>
        {error && <SaveError error={error} />}
      </SpaceBetween>
    </Modal>
  );
}
