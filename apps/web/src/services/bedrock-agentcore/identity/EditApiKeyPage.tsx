import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { updateFailure } from '../components/update-failure';
import { ResourceNotFound } from '../identity-memory/components/ResourceNotFound';
import { ApiKeyInput } from './ApiKeyInput';
import { apiKeyError } from './identity-form';
import { identityPaths } from './identity-paths';
import { identityKeys, useApiKey, useUpdateApiKey } from './identity-queries';
import type { ApiKey } from './identity-types';

function keyDescription({ secretSource, secretArn }: ApiKey): string {
  if (secretSource !== 'EXTERNAL') {
    return 'Replaces the stored key, which AgentCore never shows. Stored in AWS Secrets Manager.';
  }
  return `You keep this key in ${secretArn}. A key that you enter here is stored by AgentCore instead, and your secret is no longer used.`;
}

function EditForm({ stored }: { stored: ApiKey }) {
  const { name } = stored;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateApiKey = useUpdateApiKey(name);
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(identityKeys.apiKey(name), stored);
  const [apiKey, setApiKey] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errorText = apiKeyError(apiKey);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (errorText) return;
    const { secretArn, secretJsonKey, secretVersionId } = opened;
    updateApiKey.mutate(
      { apiKey, loaded: { secretArn, secretJsonKey, secretVersionId } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `API key ${name} updated.` });
          navigate(identityPaths.apiKey(name));
        },
        onError: (error) => {
          if (!reloadAfter(error)) notify(updateFailure(error, `API key ${name}`));
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit {name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateApiKey.isPending}
            onCancel={() => navigate(identityPaths.apiKey(name))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">API key details</Header>}>
            <ApiKeyInput
              description={keyDescription(opened)}
              value={apiKey}
              onChange={setApiKey}
              errorText={hasSubmitted ? errorText : undefined}
            />
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The API key">
              Save again to replace the key that was stored meanwhile.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditApiKeyPage() {
  const { apiKeyName = '' } = useParams();
  const query = useApiKey(apiKeyName);
  const { error, refetch } = query;
  const stored = freshData(query);

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="API key"
        id={apiKeyName}
        backHref={identityPaths.outboundAuth}
        backText="Go to Outbound Auth"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="API key" onRetry={() => void refetch()} />
    );
  }
  if (!stored) return <LoadingState text="Loading API key" />;
  return <EditForm stored={stored} />;
}
