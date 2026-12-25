import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import type { FailureMessage } from '../../../shell/notifications';
import { DASHBOARD_NAME_CONSTRAINT, dashboardNameError } from './dashboard-name';

interface DashboardNameModalProps {
  header: string;
  submitText: string;
  initialName: string;
  isSubmitting: boolean;
  /** An error from the last submit for the Name field, such as a taken name. */
  serverError: string | undefined;
  /** Why the last submit failed, when it was not the name. */
  failure?: FailureMessage;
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
  failure,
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
    <FormModal
      header={header}
      saveLabel={submitText}
      saving={isSubmitting}
      error={failure}
      onSave={submit}
      onDismiss={onDismiss}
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
    </FormModal>
  );
}
