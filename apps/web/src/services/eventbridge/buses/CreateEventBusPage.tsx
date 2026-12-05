import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { isUnsupported, type ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths } from '../eventbridge-paths';
import { useCreateEventBus } from '../eventbridge-queries';
import {
  buildCreateEventBusInput,
  createDefaultEventBusValues,
  type CreateEventBusErrors,
  type CreateEventBusValues,
  DESCRIPTION_CONSTRAINT_TEXT,
  hasCreateEventBusErrors,
  NAME_CONSTRAINT_TEXT,
  validateCreateEventBus,
} from './create-event-bus-model';

const NO_ERRORS: CreateEventBusErrors = { tagKeys: {} };
const DESCRIPTION_ROWS = 3;
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

/** Duplicate and invalid names come back as 409 and 400; they belong under the Name field. */
function isNameError(error: ApiError): boolean {
  return (
    !isUnsupported(error) && (error.status === HTTP_CONFLICT || error.status === HTTP_BAD_REQUEST)
  );
}

export function CreateEventBusPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createEventBus = useCreateEventBus();
  const [values, setValues] = useState<CreateEventBusValues>(createDefaultEventBusValues);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [nameApiError, setNameApiError] = useState<string>();
  const errors = hasSubmitted ? validateCreateEventBus(values) : NO_ERRORS;

  function change(changes: Partial<CreateEventBusValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCreateEventBusErrors(values)) {
      return;
    }
    const input = buildCreateEventBusInput(values);
    createEventBus.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Event bus ${input.name} was created successfully.`,
        });
        navigate(eventbridgePaths.eventBus(input.name));
      },
      onError: (error) => {
        if (isNameError(error)) {
          setNameApiError(error.message);
          return;
        }
        reportError(error, 'Failed to create event bus');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create event bus</Header>}
        actions={
          <FormActions
            submitLabel="Create event bus"
            isSubmitting={createEventBus.isPending}
            onCancel={() => navigate(eventbridgePaths.eventBuses)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Event bus detail</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={NAME_CONSTRAINT_TEXT}
                errorText={errors.name ?? nameApiError}
              >
                <Input
                  value={values.name}
                  placeholder="Enter event bus name"
                  ariaRequired
                  onChange={({ detail }) => {
                    setNameApiError(undefined);
                    change({ name: detail.value });
                  }}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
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
              <Header variant="h2">
                Tags - <i>optional</i>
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
        </SpaceBetween>
      </Form>
    </form>
  );
}
