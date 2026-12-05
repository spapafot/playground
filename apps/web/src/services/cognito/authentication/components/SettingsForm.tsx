import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';

interface SettingsFormProps {
  title: string;
  description?: string;
  /** Where "Cancel" goes: the section page the form came from. */
  cancelPath: string;
  isSubmitting: boolean;
  submitLabel?: string;
  onSubmit: () => void;
  children: ReactNode;
}

/**
 * The full-page edit form of one settings section: the side navigation is closed, "Cancel" and
 * "Save changes" sit at the bottom right (built without a capture: console convention).
 */
export function SettingsForm({
  title,
  description,
  cancelPath,
  isSubmitting,
  submitLabel = 'Save changes',
  onSubmit,
  children,
}: SettingsFormProps) {
  const navigate = useNavigate();

  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={description}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSubmitting}
            onCancel={() => navigate(cancelPath)}
          />
        }
      >
        <SpaceBetween size="l">{children}</SpaceBetween>
      </Form>
    </form>
  );
}
