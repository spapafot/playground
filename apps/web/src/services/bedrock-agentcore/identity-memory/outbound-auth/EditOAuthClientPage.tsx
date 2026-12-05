import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useOAuthClient, useUpdateOAuthClient } from '../identity-memory-queries';
import type { OAuthClient } from '../identity-memory-types';
import { OAuthClientFields } from './OAuthClientFields';
import {
  formValuesFromClient,
  hasOAuthClientFormErrors,
  type OAuthClientFormValues,
  toOAuthClientConfigInput,
  validateOAuthClientForm,
} from './oauth-client-form';

function EditForm({ client }: { client: OAuthClient }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateClient = useUpdateOAuthClient(client.name);
  const [values, setValues] = useState<OAuthClientFormValues>(() => formValuesFromClient(client));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateOAuthClientForm(values);
  const detailsPath = identityMemoryPaths.oauthClient(client.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasOAuthClientFormErrors(errors)) return;
    updateClient.mutate(toOAuthClientConfigInput(values), {
      onSuccess: () => {
        notify({ type: 'success', content: `OAuth client ${client.name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => reportError(error, `Failed to update OAuth client ${client.name}`),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="AgentCore takes the whole configuration again, so enter the client secret again too."
          >
            Edit {client.name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateClient.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <OAuthClientFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          isNameReadOnly
        />
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditOAuthClientPage() {
  const { clientName = '' } = useParams();
  const { data: client, error, isPending, refetch } = useOAuthClient(clientName);

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="OAuth client"
        id={clientName}
        backHref={identityMemoryPaths.outboundAuth}
        backText="Go to Outbound Auth"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="OAuth client"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading OAuth client" />;
  return <EditForm client={client} />;
}
