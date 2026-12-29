import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

interface TypedConfirmationModalProps {
  visible: boolean;
  title: string;
  /** Explains what will be destroyed. */
  children: ReactNode;
  /** The word the user must type, for example "confirm". It is also the placeholder. */
  confirmationText: string;
  /** Another word that confirms too, such as the name of the resource. The label has to say so. */
  otherConfirmationText?: string;
  /** Label of the text field, for example 'To confirm deletion, type "confirm" in the field.' */
  fieldLabel: string;
  /** Label of the primary button, for example "Delete". */
  confirmLabel: string;
  /** For what is missing besides the typed word, such as a checkbox above it. */
  confirmDisabled?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** Confirmation dialog for destructive actions that the console guards with a typed word. */
export function TypedConfirmationModal({
  visible,
  title,
  children,
  confirmationText,
  otherConfirmationText,
  fieldLabel,
  confirmLabel,
  confirmDisabled = false,
  loading = false,
  onConfirm,
  onDismiss,
}: TypedConfirmationModalProps) {
  const [typedText, setTypedText] = useState('');
  const isConfirmed =
    !confirmDisabled &&
    [confirmationText, otherConfirmationText].some(
      (text) => text?.toLowerCase() === typedText.trim().toLowerCase(),
    );

  function dismiss(): void {
    setTypedText('');
    onDismiss();
  }

  function confirm(): void {
    if (isConfirmed && !loading) {
      onConfirm();
    }
  }

  // Lets Enter in the text field confirm, like the primary button.
  function submit(event: FormEvent): void {
    event.preventDefault();
    confirm();
  }

  return (
    <Modal
      visible={visible}
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={dismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={dismiss}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!isConfirmed} loading={loading} onClick={confirm}>
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit}>
        <SpaceBetween size="m">
          <Box variant="span">{children}</Box>
          <FormField label={fieldLabel}>
            <Input
              value={typedText}
              placeholder={confirmationText}
              ariaRequired
              autoComplete={false}
              onChange={({ detail }) => setTypedText(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
