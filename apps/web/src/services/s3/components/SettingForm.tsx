import Form from '@cloudscape-design/components/form';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';

interface SettingFormProps {
  /** Where "Cancel" goes back to. */
  cancelPath: string;
  submitLabel?: string;
  isSaving: boolean;
  isSaveDisabled?: boolean;
  errorText?: string;
  /** Stands above the buttons, for example that the setting was changed elsewhere. */
  notice?: ReactNode;
  onSave: () => void;
  children: ReactNode;
}

/** The frame of every S3 edit form: its containers, the API error, then Cancel and Save changes. */
export function SettingForm({
  cancelPath,
  submitLabel = 'Save changes',
  isSaving,
  isSaveDisabled = false,
  errorText,
  notice,
  onSave,
  children,
}: SettingFormProps) {
  const navigate = useNavigate();

  function submit(event: FormEvent): void {
    event.preventDefault();
    onSave();
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        errorText={errorText}
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSaving}
            isSubmitDisabled={isSaveDisabled}
            onCancel={() => navigate(cancelPath)}
          />
        }
      >
        <SpaceBetween size="l">
          {children}
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
