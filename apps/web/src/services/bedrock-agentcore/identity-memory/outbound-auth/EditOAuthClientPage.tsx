import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
import { useReportUpdateFailure } from '../../components/update-failure';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { identityMemoryPaths } from '../identity-memory-paths';
import {
  identityMemoryKeys,
  useOAuthClient,
  useUpdateOAuthClient,
} from '../identity-memory-queries';
import type { OAuthClient } from '../identity-memory-types';
import {
  describeOAuthClient,
  formValuesFromClient,
  hasOAuthClientFormErrors,
  keepsClientSecret,
  type OAuthClientFormValues,
  reapplyOAuthClientEdits,
  toUpdateOAuthClientInput,
  validateOAuthClientForm,
} from './oauth-client-form';
import { OAuthClientFields } from './OAuthClientFields';

/** AgentCore never returns the secret, so a change of it can't be named. */
function secretNotes(stored: OAuthClient, values: OAuthClientFormValues): string[] {
  if (values.clientSecret) {
    return ['The client secret may have changed too. Saving again stores the one you entered.'];
  }
  return keepsClientSecret(stored, values)
    ? ['The client secret may have changed too. Saving again keeps the stored one.']
    : [];
}

/** The client ID, the secret and the provider belong together: a save sends all of them. */
function EditForm({ client }: { client: OAuthClient }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateClient = useUpdateOAuthClient(client.name);
  const {
    state: opened,
    opened: openedValues,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(identityMemoryKeys.oauthClient(client.name), client, formValuesFromClient, {
    reapply: reapplyOAuthClientEdits,
    describe: describeOAuthClient,
  });
  const reportFailure = useReportUpdateFailure(`OAuth client ${client.name}`);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateOAuthClientForm(values, opened);
  const detailsPath = identityMemoryPaths.oauthClient(client.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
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
      onError: (error) => reportFailure(error, reloadAfter(error)),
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
          {hasChanged && (
            <ChangedFieldsAlert
              setting="The OAuth client"
              replaced={replaced}
              notes={secretNotes(opened, values)}
            />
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
