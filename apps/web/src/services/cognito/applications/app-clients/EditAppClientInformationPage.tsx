import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications } from '../../../../shell/notifications';
import { errorsOfChanges } from '../../errors-of-changes';
import { applicationsPaths } from '../applications-paths';
import { applicationsKeys, useUpdateAppClient } from '../applications-queries';
import type { AppClientDetail } from '../applications-types';
import { CLIENT_NAME_CONSTRAINT, validateClientName } from './app-client-options';
import { AppClientLoader } from './AppClientLoader';
import { toClientChanges } from './client-changes';
import { ClientSettingsFields } from './ClientSettingsFields';
import {
  type ClientSettingsErrors,
  type ClientSettingsFormState,
  clientSettingsFromDetail,
  hasErrors,
  otherAuthFlows,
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
  const updateAppClient = useUpdateAppClient(poolId, appClient.clientId);
  const loaded = useLoadedState(applicationsKeys.appClient(poolId, appClient.clientId), appClient);
  const openedSettings = clientSettingsFromDetail(appClient);
  const [clientName, setClientName] = useState(appClient.clientName);
  const [settings, setSettings] = useState<ClientSettingsFormState>(openedSettings);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailPath = applicationsPaths.appClient(poolId, appClient.clientId);
  const nameError = hasSubmitted ? validateClientName(clientName) : undefined;
  const errors: ClientSettingsErrors = errorsOfChanges(
    validateClientSettings(settings),
    { ...openedSettings },
    { ...settings },
  );
  const settingsErrors = hasSubmitted ? errors : {};
  const failure = saveFailure(updateAppClient.error, 'Failed to update app client');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateClientName(clientName) || hasErrors(errors)) return;
    const name = clientName.trim();
    const changes = toClientChanges(
      { clientName: appClient.clientName, ...toClientSettings(openedSettings) },
      { clientName: name, ...toClientSettings(settings) },
      loaded.state,
    );
    if (!changes) {
      navigate(detailPath);
      return;
    }
    updateAppClient.mutate(changes, {
      onError: (error) => loaded.reloadAfter(error),
      onSuccess: () => {
        notify({ type: 'success', content: `App client ${name} updated.` });
        navigate(detailPath);
      },
    });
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
        <SpaceBetween size="l">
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
                otherFlows={otherAuthFlows(openedSettings.explicitAuthFlows)}
                onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
              />
            </SpaceBetween>
          </Container>
          {loaded.hasChanged && (
            <ChangedElsewhereAlert setting="A token expiration">
              Save again to replace the token expirations that you changed with the values on this
              page, or cancel to see the current ones.
            </ChangedElsewhereAlert>
          )}
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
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
