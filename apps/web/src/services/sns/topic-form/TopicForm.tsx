import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import { FormActions } from '../../../components/FormActions';
import { ArchivePolicySection } from '../archive/ArchivePolicySection';
import { DeliveryLoggingSection } from '../delivery-logging/DeliveryLoggingSection';
import { AccessPolicySection } from './AccessPolicySection';
import { ActiveTracingSection } from './ActiveTracingSection';
import { DeliveryPolicySection } from './DeliveryPolicySection';
import { DetailsSection } from './DetailsSection';
import { EncryptionSection } from './EncryptionSection';
import { TagsSection } from './TagsSection';
import {
  hasErrors,
  validateTopicForm,
  type TopicFormContext,
  type TopicFormErrors,
  type TopicFormMode,
  type TopicFormValues,
} from './topic-form-model';

const NO_ERRORS: TopicFormErrors = {
  fields: {},
  deliveryPolicy: {},
  deliveryLogging: {},
  tagKeys: [],
};

interface TopicFormProps {
  mode: TopicFormMode;
  title: string;
  submitLabel: string;
  initialValues: TopicFormValues;
  context: TopicFormContext;
  isSubmitting: boolean;
  /** The tags of the topic that is edited. */
  storedTags?: Record<string, string>;
  /** Stands above the buttons, such as why the last save was refused. */
  notice?: ReactNode;
  /** Called with values that passed validation. */
  onSubmit: (values: TopicFormValues) => void;
  onCancel: () => void;
}

export function TopicForm({
  mode,
  title,
  submitLabel,
  initialValues,
  context,
  isSubmitting,
  storedTags,
  notice,
  onSubmit,
  onCancel,
}: TopicFormProps) {
  const [values, setValues] = useState(initialValues);
  // Errors stay hidden until the first submit, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateTopicForm(values, mode) : NO_ERRORS;

  function change(changes: Partial<TopicFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasErrors(validateTopicForm(values, mode))) {
      onSubmit(values);
    }
  }

  const sectionProps = { mode, values, errors, onChange: change };

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <DetailsSection {...sectionProps} />
          <EncryptionSection {...sectionProps} />
          <AccessPolicySection context={context} {...sectionProps} />
          {values.type === 'Standard' ? (
            <DeliveryPolicySection {...sectionProps} />
          ) : (
            <ArchivePolicySection {...sectionProps} />
          )}
          <DeliveryLoggingSection {...sectionProps} />
          <TagsSection storedTags={storedTags} {...sectionProps} />
          <ActiveTracingSection {...sectionProps} />
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
