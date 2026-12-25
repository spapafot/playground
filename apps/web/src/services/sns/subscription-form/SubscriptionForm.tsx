import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import type { QueueSummary } from '../../../api/types';
import { FormActions } from '../../../components/FormActions';
import type { TopicSummary } from '../sns-types';
import { FilterPolicySection, RedrivePolicySection } from './PolicySections';
import { SubscriptionDetailsSection } from './SubscriptionDetailsSection';
import {
  hasErrors,
  validateSubscriptionForm,
  type SubscriptionFormErrors,
  type SubscriptionFormMode,
  type SubscriptionFormValues,
} from './subscription-form-model';

const NO_ERRORS: SubscriptionFormErrors = {};

interface SubscriptionFormProps {
  mode: SubscriptionFormMode;
  title: string;
  submitLabel: string;
  initialValues: SubscriptionFormValues;
  /** Offered in the Topic ARN suggestions. */
  topics: TopicSummary[];
  /** Offered as SQS endpoints and dead-letter queues. */
  queues: QueueSummary[];
  isSubmitting: boolean;
  /** Stands above the buttons, such as why the last save was refused. */
  notice?: ReactNode;
  /** Called with values that passed validation. */
  onSubmit: (values: SubscriptionFormValues) => void;
  onCancel: () => void;
}

export function SubscriptionForm({
  mode,
  title,
  submitLabel,
  initialValues,
  topics,
  queues,
  isSubmitting,
  notice,
  onSubmit,
  onCancel,
}: SubscriptionFormProps) {
  const [values, setValues] = useState(initialValues);
  // Errors stay hidden until the first submit, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateSubscriptionForm(values, mode) : NO_ERRORS;

  function change(changes: Partial<SubscriptionFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasErrors(validateSubscriptionForm(values, mode))) {
      onSubmit(values);
    }
  }

  const sectionProps = {
    values,
    errors,
    defaultExpanded: mode === 'edit',
    onChange: change,
  };

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <SubscriptionDetailsSection
            mode={mode}
            values={values}
            errors={errors}
            topics={topics}
            queues={queues}
            onChange={change}
          />
          <FilterPolicySection {...sectionProps} />
          <RedrivePolicySection {...sectionProps} queues={queues} />
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
