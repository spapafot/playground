import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';

import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { CustomKeyField } from '../components/CustomKeyField';
import { LoggingFields } from '../components/LoggingFields';
import { OptionalLabel } from '../components/OptionalLabel';
import { DeadLetterQueueFields } from '../targets/DeadLetterQueueFields';
import {
  DESCRIPTION_CONSTRAINT_TEXT,
  type EventBusFormErrors,
  type EventBusFormValues,
  hasEventBusFormErrors,
  NAME_CONSTRAINT_TEXT,
  suggestedEventBusLogGroup,
  validateEventBusForm,
} from './event-bus-form-model';

const NO_ERRORS: EventBusFormErrors = { tagKeys: {} };
const DESCRIPTION_ROWS = 3;

/** A name the API refused, shown on the Name field until the user changes it. */
export interface RejectedBusName {
  name: string;
  message: string;
}

interface EventBusFormProps {
  mode: 'create' | 'edit';
  initialValues: EventBusFormValues;
  isSaving: boolean;
  rejectedName?: RejectedBusName | null;
  /** Called with values that passed the validation. */
  onSubmit: (values: EventBusFormValues) => void;
  onCancel: () => void;
}

export function EventBusForm({
  mode,
  initialValues,
  isSaving,
  rejectedName = null,
  onSubmit,
  onCancel,
}: EventBusFormProps) {
  const [values, setValues] = useState(initialValues);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateEventBusForm(values, mode) : NO_ERRORS;
  const title = mode === 'create' ? 'Create event bus' : 'Edit event bus';
  const nameApiError = rejectedName?.name === values.name.trim() ? rejectedName.message : undefined;

  function change(changes: Partial<EventBusFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!hasEventBusFormErrors(validateEventBusForm(values, mode))) onSubmit(values);
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions
            submitLabel={mode === 'create' ? 'Create event bus' : 'Save changes'}
            isSubmitting={isSaving}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Event bus detail</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={mode === 'create' ? NAME_CONSTRAINT_TEXT : undefined}
                errorText={errors.name ?? nameApiError}
              >
                <Input
                  value={values.name}
                  placeholder="Enter event bus name"
                  ariaRequired
                  disabled={mode === 'edit'}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={<OptionalLabel>Description</OptionalLabel>}
                constraintText={DESCRIPTION_CONSTRAINT_TEXT}
                errorText={errors.description}
              >
                <Textarea
                  value={values.description}
                  rows={DESCRIPTION_ROWS}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The policy of your own key must allow events.amazonaws.com to use it."
              >
                Encryption
              </Header>
            }
          >
            <CustomKeyField
              usesCustomKey={values.usesCustomKey}
              value={values.kmsKeyIdentifier}
              errorText={errors.kmsKey}
              onUsesCustomKeyChange={(usesCustomKey) => change({ usesCustomKey })}
              onChange={(kmsKeyIdentifier) => change({ kmsKeyIdentifier })}
            />
          </Container>
          <Container header={<Header variant="h2">Dead-letter queue</Header>}>
            <DeadLetterQueueFields
              value={values.deadLetterQueue}
              errorText={errors.deadLetterQueueArn}
              queueDescription="Playground adds a statement to the queue's access policy so that this event bus can send messages to it."
              onChange={(deadLetterQueue) => change({ deadLetterQueue })}
            />
          </Container>
          <Container header={<Header variant="h2">Logs</Header>}>
            <LoggingFields
              value={values.logging}
              suggestedLogGroupName={suggestedEventBusLogGroup(values)}
              logGroupDescription="Created when it doesn't exist."
              dataLabel="Include event detail"
              dataDescription="Adds the detail of each event to the log."
              errorText={errors.logGroupName}
              onChange={(logging) => change({ logging })}
            />
          </Container>
          {mode === 'create' && (
            <Container
              header={
                <Header variant="h2">
                  <OptionalLabel>Tags</OptionalLabel>
                </Header>
              }
            >
              <TagsEditor
                tags={values.tags}
                keyErrors={errors.tagKeys}
                empty="No tags associated with this resource."
                onChange={(tags) => change({ tags })}
              />
            </Container>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
