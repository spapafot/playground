import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import type { FailureMessage } from '../../../../shell/notifications';

interface SettingsFormProps {
  title: string;
  description?: string;
  /** Where "Cancel" goes: the section page the form came from. */
  cancelPath: string;
  isSubmitting: boolean;
  /** Why the last save was refused, shown above the buttons. */
  failure?: FailureMessage;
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
  failure,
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
        <SpaceBetween size="l">
          <SpaceBetween size="l">{children}</SpaceBetween>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
