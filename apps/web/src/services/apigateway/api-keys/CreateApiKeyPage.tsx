import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import {
  type ApiKeyFormErrors,
  type ApiKeyFormValues,
  buildCreateApiKeyInput,
  createDefaultApiKeyValues,
  hasApiKeyErrors,
  type KeyValueMode,
  MIN_KEY_VALUE_LENGTH,
  validateApiKey,
} from './api-key-form-model';
import { useCreateApiKey } from './api-keys-queries';

const VALUE_MODES = [
  {
    value: 'auto',
    label: 'Auto generate',
    description: 'API Gateway generates a 40-character key.',
  },
  { value: 'custom', label: 'Custom', description: 'Enter your own key.' },
];

/** Built without a capture: Create API key, with tags as the console's other create forms. */
export function CreateApiKeyPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const create = useCreateApiKey();
  const [values, setValues] = useState<ApiKeyFormValues>(createDefaultApiKeyValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateApiKey(values);
  const shownErrors: ApiKeyFormErrors = hasSubmitted ? errors : { tags: [] };

  function change(changes: Partial<ApiKeyFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasApiKeyErrors(errors)) return;
    const input = buildCreateApiKeyInput(values);
    create.mutate(input, {
      onSuccess: (apiKey) => {
        notify({ type: 'success', content: `Successfully created API key ${input.name}.` });
        navigate(apigatewayPaths.apiKey(apiKey.id));
      },
      onError: (error) => reportError(error, 'Failed to create the API key'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create API key</Header>}
        actions={
          <FormActions
            submitLabel="Create API key"
            isSubmitting={create.isPending}
            onCancel={() => navigate(apigatewayPaths.apiKeys)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">API key details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Name" errorText={shownErrors.name}>
                <Input
                  value={values.name}
                  ariaLabel="Name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                errorText={shownErrors.description}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField label="API key">
                <RadioGroup
                  value={values.valueMode}
                  items={VALUE_MODES}
                  ariaLabel="API key"
                  onChange={({ detail }) => change({ valueMode: detail.value as KeyValueMode })}
                />
              </FormField>
              {values.valueMode === 'custom' && (
                <FormField
                  label="Custom API key"
                  constraintText={`${MIN_KEY_VALUE_LENGTH} to 128 printable characters, no spaces.`}
                  errorText={shownErrors.value}
                >
                  <Input
                    value={values.value}
                    ariaLabel="Custom API key"
                    onChange={({ detail }) => change({ value: detail.value })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={values.tags}
              keyErrors={shownErrors.tags}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
