import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';

import { FormActions } from '../../../components/FormActions';
import {
  type EventSubscriptionFormState,
  hasErrors,
  updateForm,
  validateSubscriptionForm,
} from './event-subscription-form';
import { EventSubscriptionForm } from './EventSubscriptionForm';

interface EventSubscriptionFormPageProps {
  title: string;
  initialState: EventSubscriptionFormState;
  submitLabel: string;
  isSubmitting: boolean;
  /** The name can't change once the subscription exists. */
  isEdit: boolean;
  onCancel: () => void;
  onSubmit: (state: EventSubscriptionFormState) => void;
}

/** The create and edit page around the form; errors show from the first submit on. */
export function EventSubscriptionFormPage({
  title,
  initialState,
  submitLabel,
  isSubmitting,
  isEdit,
  onCancel,
  onSubmit,
}: EventSubscriptionFormPageProps) {
  const [state, setState] = useState(initialState);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = isSubmitted ? validateSubscriptionForm(state, !isEdit) : {};

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(validateSubscriptionForm(state, !isEdit))) return;
    onSubmit({ ...state, name: state.name.trim() });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <EventSubscriptionForm
          state={state}
          errors={errors}
          isNameReadOnly={isEdit}
          onChange={(patch) => setState((current) => updateForm(current, patch))}
        />
      </Form>
    </form>
  );
}
