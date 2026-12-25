import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications } from '../../../../shell/notifications';
import { applicationsPaths } from '../applications-paths';
import { useCreateAppClient } from '../applications-queries';
import {
  CLIENT_NAME_CONSTRAINT,
  RETURN_URL_CONSTRAINT,
  validateAppUrl,
  validateClientName,
} from './app-client-options';
import {
  APPLICATION_TYPES,
  applicationTypeOption,
  type ApplicationType,
  type CreateAppClientFormValues,
  toCreateAppClientInput,
} from './application-types';
import { ClientSettingsFields } from './ClientSettingsFields';
import {
  type ClientSettingsFormState,
  defaultClientSettings,
  hasErrors,
  validateClientSettings,
} from './client-settings-form';
import { CustomScopesField } from './CustomScopesField';

const DEFAULT_TYPE: ApplicationType = 'traditional';

interface CreateFormErrors {
  clientName?: string;
  returnUrl?: string;
  customScopes?: string;
}

function validateForm(values: CreateAppClientFormValues): CreateFormErrors {
  const isMachineToMachine = values.applicationType === 'm2m';
  const returnUrl = values.returnUrl.trim();
  return {
    clientName: validateClientName(values.clientName),
    returnUrl: !isMachineToMachine && returnUrl ? validateAppUrl(returnUrl) : undefined,
    customScopes:
      isMachineToMachine && values.customScopes.length === 0
        ? 'Choose at least one custom scope.'
        : undefined,
  };
}

/** Built without a capture: the set-up wizard's application tiles plus the client settings. */
export function CreateAppClientPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createAppClient = useCreateAppClient(poolId);
  const [values, setValues] = useState<CreateAppClientFormValues>({
    applicationType: DEFAULT_TYPE,
    clientName: '',
    returnUrl: '',
    customScopes: [],
    settings: defaultClientSettings(applicationTypeOption(DEFAULT_TYPE).explicitAuthFlows),
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isAdvancedExpanded, setIsAdvancedExpanded] = useState(false);
  const formErrors = hasSubmitted ? validateForm(values) : {};
  const settingsErrors = hasSubmitted ? validateClientSettings(values.settings) : {};
  const isMachineToMachine = values.applicationType === 'm2m';
  const failure = dialogFailure(createAppClient.error, 'Failed to create app client');

  function update(changes: Partial<CreateAppClientFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function updateSettings(changes: Partial<ClientSettingsFormState>): void {
    setValues((current) => ({ ...current, settings: { ...current.settings, ...changes } }));
  }

  function changeType(applicationType: ApplicationType): void {
    updateSettings({ explicitAuthFlows: applicationTypeOption(applicationType).explicitAuthFlows });
    update({ applicationType });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const settingsHaveErrors = hasErrors(validateClientSettings(values.settings));
    if (settingsHaveErrors) setIsAdvancedExpanded(true);
    if (hasErrors(validateForm(values)) || settingsHaveErrors) return;
    const input = toCreateAppClientInput(values);
    createAppClient.mutate(input, {
      onSuccess: (appClient) => {
        notify({ type: 'success', content: `App client ${appClient.clientName} created.` });
        navigate(applicationsPaths.appClient(poolId, appClient.clientId));
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="An app client is the configuration that your app uses to call Amazon Cognito."
          >
            Create app client
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create app client"
            isSubmitting={createAppClient.isPending}
            onCancel={() => navigate(applicationsPaths.appClients(poolId))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" description="Choose an application type and give it a name.">
                Define your application
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Application type"
                info={<InfoLink topic="Application type" />}
                description="Choose the type of application that you're developing."
                stretch
              >
                <Tiles
                  value={values.applicationType}
                  ariaLabel="Application type"
                  columns={2}
                  items={APPLICATION_TYPES.map((option) => ({
                    value: option.value,
                    label: option.label,
                    description: option.description,
                  }))}
                  onChange={({ detail }) => changeType(detail.value as ApplicationType)}
                />
              </FormField>
              <FormField
                label="App client name"
                constraintText={CLIENT_NAME_CONSTRAINT}
                errorText={formErrors.clientName}
              >
                <Input
                  value={values.clientName}
                  placeholder="Enter a name"
                  onChange={({ detail }) => update({ clientName: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {isMachineToMachine ? (
            <Container
              header={
                <Header
                  variant="h2"
                  description="A machine-to-machine client gets access tokens for the custom scopes of your resource servers."
                >
                  Resource server scopes
                </Header>
              }
            >
              <CustomScopesField
                poolId={poolId}
                label="Custom scopes"
                description="Choose the scopes that this app client can request."
                selectedScopes={values.customScopes}
                errorText={formErrors.customScopes}
                onChange={(customScopes) => update({ customScopes })}
              />
            </Container>
          ) : (
            <Container
              header={
                <Header
                  variant="h2"
                  description="Choose a return URL. Cognito redirects to this URL after successful sign-in with the managed login pages on your user pool domain. Your application can then process the resulting tokens."
                >
                  Add a return URL - optional
                </Header>
              }
            >
              <FormField
                label="Return URL"
                info={<InfoLink topic="Return URL" />}
                constraintText={RETURN_URL_CONSTRAINT}
                errorText={formErrors.returnUrl}
              >
                <Input
                  value={values.returnUrl}
                  placeholder="https://"
                  inputMode="url"
                  onChange={({ detail }) => update({ returnUrl: detail.value })}
                />
              </FormField>
            </Container>
          )}
          <ExpandableSection
            variant="container"
            headerText="Advanced app client settings"
            headerDescription="Authentication flows, token expirations and security settings."
            expanded={isAdvancedExpanded}
            onChange={({ detail }) => setIsAdvancedExpanded(detail.expanded)}
          >
            <ClientSettingsFields
              state={values.settings}
              errors={settingsErrors}
              onChange={updateSettings}
            />
          </ExpandableSection>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
