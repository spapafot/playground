import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { applicationsPaths } from '../applications-paths';
import { useUpdateAppClient } from '../applications-queries';
import type { AppClientDetail } from '../applications-types';
import { CLIENT_NAME_CONSTRAINT, validateClientName } from './app-client-options';
import { AppClientLoader } from './AppClientLoader';
import { ClientSettingsFields } from './ClientSettingsFields';
import {
  type ClientSettingsFormState,
  clientSettingsFromDetail,
  hasErrors,
  toClientSettings,
  validateClientSettings,
} from './client-settings-form';

interface EditInformationFormProps {
  poolId: string;
  appClient: AppClientDetail;
}

function EditInformationForm({ poolId, appClient }: EditInformationFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateAppClient = useUpdateAppClient(poolId, appClient.clientId);
  const [clientName, setClientName] = useState(appClient.clientName);
  const [settings, setSettings] = useState<ClientSettingsFormState>(() =>
    clientSettingsFromDetail(appClient),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailPath = applicationsPaths.appClient(poolId, appClient.clientId);
  const nameError = hasSubmitted ? validateClientName(clientName) : undefined;
  const settingsErrors = hasSubmitted ? validateClientSettings(settings) : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateClientName(clientName) || hasErrors(validateClientSettings(settings))) return;
    const name = clientName.trim();
    updateAppClient.mutate(
      { clientName: name, ...toClientSettings(settings) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `App client ${name} updated.` });
          navigate(detailPath);
        },
        onError: (error) => reportError(error, 'Failed to update app client'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit app client information</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateAppClient.isPending}
            onCancel={() => navigate(detailPath)}
          />
        }
      >
        <Container header={<Header variant="h2">App client information</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="App client name"
              constraintText={CLIENT_NAME_CONSTRAINT}
              errorText={nameError}
            >
              <Input value={clientName} onChange={({ detail }) => setClientName(detail.value)} />
            </FormField>
            <ClientSettingsFields
              state={settings}
              errors={settingsErrors}
              onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
            />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture. Saves through updateUserPoolClient, so the login pages stay. */
export function EditAppClientInformationPage() {
  const { poolId = '', clientId = '' } = useParams();
  return (
    <AppClientLoader poolId={poolId} clientId={clientId}>
      {(appClient) => <EditInformationForm poolId={poolId} appClient={appClient} />}
    </AppClientLoader>
  );
}
