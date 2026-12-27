import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';

import { FormActions } from '../../../components/FormActions';
import {
  type EventSubscriptionFormErrors,
  type EventSubscriptionFormState,
  hasErrors,
  updateForm,
} from './event-subscription-form';
import { EventSubscriptionForm } from './EventSubscriptionForm';

interface EventSubscriptionFormPageProps {
  title: string;
  state: EventSubscriptionFormState;
  onChange: (state: EventSubscriptionFormState) => void;
  errors: EventSubscriptionFormErrors;
  /** Above the buttons, for what a refused save has to say. */
  alert?: ReactNode;
  submitLabel: string;
  isSubmitting: boolean;
  /** The name can't change once the subscription exists. */
  isEdit: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}

/** The create and edit page around the form; errors show from the first submit on. */
export function EventSubscriptionFormPage({
  title,
  state,
  onChange,
  errors,
  alert,
  submitLabel,
  isSubmitting,
  isEdit,
  onCancel,
  onSubmit,
}: EventSubscriptionFormPageProps) {
  const [isSubmitted, setIsSubmitted] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!hasErrors(errors)) onSubmit();
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <EventSubscriptionForm
            state={state}
            errors={isSubmitted ? errors : {}}
            isNameReadOnly={isEdit}
            onChange={(patch) => onChange(updateForm(state, patch))}
          />
          {alert}
        </SpaceBetween>
      </Form>
    </form>
  );
}
