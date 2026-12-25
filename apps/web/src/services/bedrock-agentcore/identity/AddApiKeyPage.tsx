import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { API_KEY_NAME_CONSTRAINT, apiKeyError, apiKeyNameError } from './identity-form';
import { identityPaths } from './identity-paths';
import { useCreateApiKey } from './identity-queries';
import { ApiKeyInput } from './ApiKeyInput';

/** Built without a capture: "Add Outbound Auth" for an API key. */
export function AddApiKeyPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createApiKey = useCreateApiKey();
  const [name, setName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = { name: apiKeyNameError(name), apiKey: apiKeyError(apiKey) };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (errors.name || errors.apiKey) return;
    createApiKey.mutate(
      { name, apiKey },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `API key ${name} added.` });
          navigate(identityPaths.apiKey(name));
        },
        onError: (error) => reportError(error, 'Failed to add API key'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Add an API key that lets a runtime or Gateway access resources of a third-party provider."
          >
            Add API key
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Add API key"
            isSubmitting={createApiKey.isPending}
            onCancel={() => navigate(identityPaths.outboundAuth)}
          />
        }
      >
        <Container header={<Header variant="h2">API key details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Name"
              constraintText={API_KEY_NAME_CONSTRAINT}
              errorText={hasSubmitted ? errors.name : undefined}
            >
              <Input
                value={name}
                placeholder="Enter a name"
                invalid={hasSubmitted && Boolean(errors.name)}
                onChange={({ detail }) => setName(detail.value)}
              />
            </FormField>
            <ApiKeyInput
              description="Stored in AWS Secrets Manager. AgentCore never shows it again."
              value={apiKey}
              onChange={setApiKey}
              errorText={hasSubmitted ? errors.apiKey : undefined}
            />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
