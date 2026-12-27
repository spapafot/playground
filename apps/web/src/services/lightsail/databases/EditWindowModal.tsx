import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';

interface EditWindowModalProps {
  title: string;
  label: string;
  constraintText: string;
  initialValue: string;
  validate: (value: string) => string | null;
  isSaving: boolean;
  onSave: (value: string) => void;
  onClose: () => void;
}

/** Edits the backup or the maintenance window (built without a capture). */
export function EditWindowModal({
  title,
  label,
  constraintText,
  initialValue,
  validate,
  isSaving,
  onSave,
  onClose,
}: EditWindowModalProps) {
  const [value, setValue] = useState(initialValue);
  const [isSubmitted, setSubmitted] = useState(false);
  const error = validate(value.trim());

  function save(): void {
    setSubmitted(true);
    if (!error) onSave(value.trim());
  }

  return (
    <Modal
      visible
      header={title}
      onDismiss={onClose}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onClose}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={isSaving} onClick={save}>
                Save
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label={label}
        constraintText={constraintText}
        errorText={isSubmitted ? error : null}
      >
        <Input value={value} onChange={({ detail }) => setValue(detail.value)} />
      </FormField>
    </Modal>
  );
}
