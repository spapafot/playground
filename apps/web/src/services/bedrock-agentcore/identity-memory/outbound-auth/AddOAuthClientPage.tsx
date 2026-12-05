import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useCreateOAuthClient } from '../identity-memory-queries';
import { OAuthClientFields } from './OAuthClientFields';
import {
  EMPTY_OAUTH_CLIENT_FORM,
  hasOAuthClientFormErrors,
  type OAuthClientFormValues,
  toCreateOAuthClientInput,
  validateOAuthClientForm,
} from './oauth-client-form';

/** Built without a capture: "Add Outbound Auth" for an OAuth client (API keys are left out). */
export function AddOAuthClientPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createClient = useCreateOAuthClient();
  const [values, setValues] = useState<OAuthClientFormValues>(EMPTY_OAUTH_CLIENT_FORM);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateOAuthClientForm(values);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasOAuthClientFormErrors(errors)) return;
    createClient.mutate(toCreateOAuthClientInput(values), {
      onSuccess: (client) => {
        notify({ type: 'success', content: `OAuth client ${client.name} added.` });
        navigate(identityMemoryPaths.oauthClient(client.name));
      },
      onError: (error) => reportError(error, 'Failed to add OAuth client'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Add OAuth client" />}
            description="Add an OAuth client that lets a runtime or Gateway access resources of a third-party provider on behalf of your users."
          >
            Add OAuth client
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Add OAuth client"
            isSubmitting={createClient.isPending}
            onCancel={() => navigate(identityMemoryPaths.outboundAuth)}
          />
        }
      >
        <OAuthClientFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
        />
      </Form>
    </form>
  );
}
