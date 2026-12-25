import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import type { QueueSummary } from '../../../api/types';
import { FormActions } from '../../../components/FormActions';
import { AccessPolicySection } from './AccessPolicySection';
import { ConfigurationSection } from './ConfigurationSection';
import { DeadLetterQueueSection } from './DeadLetterQueueSection';
import { DetailsSection } from './DetailsSection';
import { EncryptionSection } from './EncryptionSection';
import {
  hasErrors,
  validateQueueForm,
  type QueueFormContext,
  type QueueFormErrors,
  type QueueFormMode,
  type QueueFormValues,
} from './queue-form-model';
import { RedriveAllowPolicySection } from './RedriveAllowPolicySection';
import { TagsSection } from './TagsSection';

const NO_ERRORS: QueueFormErrors = { fields: {}, tagKeys: {} };

interface QueueFormProps {
  mode: QueueFormMode;
  title: string;
  submitLabel: string;
  initialValues: QueueFormValues;
  context: QueueFormContext;
  /** Existing queues offered as dead-letter queue and redrive source queues. */
  candidateQueues: QueueSummary[];
  isSubmitting: boolean;
  /** The tags of the queue that is edited. */
  storedTags?: Record<string, string>;
  /** Stands above the buttons, such as why the last save was refused. */
  notice?: ReactNode;
  /** Called with values that passed validation. */
  onSubmit: (values: QueueFormValues) => void;
  onCancel: () => void;
}

export function QueueForm({
  mode,
  title,
  submitLabel,
  initialValues,
  context,
  candidateQueues,
  isSubmitting,
  storedTags,
  notice,
  onSubmit,
  onCancel,
}: QueueFormProps) {
  const [values, setValues] = useState(initialValues);
  // Errors stay hidden until the first submit, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateQueueForm(values, mode) : NO_ERRORS;

  function change(changes: Partial<QueueFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasErrors(validateQueueForm(values, mode))) {
      onSubmit(values);
    }
  }

  const sectionProps = { values, errors: errors.fields, onChange: change };

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <DetailsSection mode={mode} {...sectionProps} />
          <ConfigurationSection {...sectionProps} />
          <EncryptionSection {...sectionProps} />
          <AccessPolicySection context={context} {...sectionProps} />
          <RedriveAllowPolicySection candidateQueues={candidateQueues} {...sectionProps} />
          <DeadLetterQueueSection candidateQueues={candidateQueues} {...sectionProps} />
          <TagsSection
            tags={values.tags}
            keyErrors={errors.tagKeys}
            storedTags={storedTags}
            onChange={(tags) => change({ tags })}
          />
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
