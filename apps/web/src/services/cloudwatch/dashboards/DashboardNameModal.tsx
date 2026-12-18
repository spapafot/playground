import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DASHBOARD_NAME_CONSTRAINT, dashboardNameError } from './dashboard-name';

interface DashboardNameModalProps {
  header: string;
  submitText: string;
  initialName: string;
  isSubmitting: boolean;
  /** An error from the last submit for the Name field, such as a taken name. */
  serverError: string | undefined;
  onNameChange: () => void;
  onSubmit: (name: string) => void;
  onDismiss: () => void;
}

/** "Rename dashboard" and "Save dashboard as" (built without a capture): one name field. */
export function DashboardNameModal({
  header,
  submitText,
  initialName,
  isSubmitting,
  serverError,
  onNameChange,
  onSubmit,
  onDismiss,
}: DashboardNameModalProps) {
  const [name, setName] = useState(initialName);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const nameError = dashboardNameError(name);

  function submit(): void {
    setIsSubmitted(true);
    if (!nameError) onSubmit(name);
  }

  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSubmitting} onClick={submit}>
              {submitText}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <FormField
          label="Dashboard name"
          constraintText={DASHBOARD_NAME_CONSTRAINT}
          errorText={(isSubmitted ? nameError : undefined) ?? serverError}
        >
          <Input
            value={name}
            placeholder="Dashboard name"
            ariaLabel="Dashboard name"
            onChange={({ detail }) => {
              setName(detail.value);
              onNameChange();
            }}
          />
        </FormField>
      </form>
    </Modal>
  );
}
