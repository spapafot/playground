import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
import { rebaseValues } from '../../components/rebase-values';
import { updateFailure } from '../../components/update-failure';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { identityMemoryPaths } from '../identity-memory-paths';
import {
  identityMemoryKeys,
  useOAuthClient,
  useUpdateOAuthClient,
} from '../identity-memory-queries';
import type { OAuthClient } from '../identity-memory-types';
import { OAuthClientFields } from './OAuthClientFields';
import {
  formValuesFromClient,
  hasOAuthClientFormErrors,
  type OAuthClientFormValues,
  toUpdateOAuthClientInput,
  validateOAuthClientForm,
} from './oauth-client-form';

/** The client ID, the secret and the provider belong together: a save sends all of them. */
function EditForm({ client }: { client: OAuthClient }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateClient = useUpdateOAuthClient(client.name);
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(identityMemoryKeys.oauthClient(client.name), client);
  const [values, setValues] = useState<OAuthClientFormValues>(() => formValuesFromClient(client));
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
        const isReloaded = reloadAfter(error, (stored) =>
          setValues((current) => rebaseValues(openedValues, current, formValuesFromClient(stored))),
        );
        if (!isReloaded) notify(updateFailure(error, `OAuth client ${client.name}`));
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
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            storedClient={opened}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The OAuth client">
              The form now holds your changes on top of the new configuration. Check them and save
              again.
            </ChangedElsewhereAlert>
          )}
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
