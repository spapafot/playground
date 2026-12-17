import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent, ReactNode } from 'react';

import type { ApiError } from '../../../api/client';

interface FormModalProps {
  title: string;
  /** "Save changes" unless the dialog creates something. */
  submitLabel?: string;
  /** Title of the alert with the refusal, for example "Failed to create namespace". */
  errorHeader: string;
  error: ApiError | null;
  isSubmitting: boolean;
  onSubmit: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/**
 * A dialog with a small form. Mount it only while it is open, so each opening starts from the
 * stored values. A refusal shows in the dialog, next to the fields it is about.
 */
export function FormModal({
  title,
  submitLabel = 'Save changes',
  errorHeader,
  error,
  isSubmitting,
  onSubmit,
  onDismiss,
  children,
}: FormModalProps) {
  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!isSubmitting) onSubmit();
  }

  return (
    <Modal
      visible
      size="large"
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" formAction="none" loading={isSubmitting} onClick={onSubmit}>
              {submitLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit}>
        <SpaceBetween size="l">
          {children}
          {error && (
            <Alert type="error" header={errorHeader}>
              {error.message}
            </Alert>
          )}
        </SpaceBetween>
      </form>
    </Modal>
  );
}
