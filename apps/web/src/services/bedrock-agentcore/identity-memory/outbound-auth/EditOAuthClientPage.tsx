import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
import { ChangedAlert } from '../../components/ChangedAlert';
import { updateFailure } from '../../components/update-failure';
import { useRebasedForm } from '../../components/use-rebased-form';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { identityMemoryPaths } from '../identity-memory-paths';
import {
  identityMemoryKeys,
  useOAuthClient,
  useUpdateOAuthClient,
} from '../identity-memory-queries';
import type { OAuthClient } from '../identity-memory-types';
import {
  formValuesFromClient,
  hasOAuthClientFormErrors,
  rebaseOAuthClientValues,
  toUpdateOAuthClientInput,
  validateOAuthClientForm,
} from './oauth-client-form';
import { OAuthClientFields } from './OAuthClientFields';

/** The client ID, the secret and the provider belong together: a save sends all of them. */
function EditForm({ client }: { client: OAuthClient }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateClient = useUpdateOAuthClient(client.name);
  const { opened, values, change, replaced, reloadAfter } = useRebasedForm({
    queryKey: identityMemoryKeys.oauthClient(client.name),
    openedWith: client,
    toValues: formValuesFromClient,
    rebase: rebaseOAuthClientValues,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateOAuthClientForm(values, opened);
  const detailsPath = identityMemoryPaths.oauthClient(client.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const openedValues = formValuesFromClient(opened);
    if (Object.keys(changedFields(openedValues, values)).length === 0) {
      navigate(detailsPath);
      return;
    }
    if (hasOAuthClientFormErrors(errors)) return;
    updateClient.mutate(toUpdateOAuthClientInput(opened, values), {
      onSuccess: () => {
        notify({ type: 'success', content: `OAuth client ${client.name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) notify(updateFailure(error, `OAuth client ${client.name}`));
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={
              opened.needsClientSecret
                ? 'AgentCore takes the whole configuration again, so enter the client secret again too.'
                : undefined
            }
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
        <SpaceBetween size="l">
          <OAuthClientFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            storedClient={opened}
          />
          <ChangedAlert setting="The OAuth client" replaced={replaced} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditOAuthClientPage() {
  const { clientName = '' } = useParams();
  const query = useOAuthClient(clientName);
  const { error, refetch } = query;
  const client = freshData(query);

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
  if (!client) return <LoadingState text="Loading OAuth client" />;
  return <EditForm client={client} />;
}
