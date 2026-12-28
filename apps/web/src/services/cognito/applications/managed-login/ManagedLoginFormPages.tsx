import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { dialogFailure } from '../../../../components/dialog-failure';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { JsonEditor } from '../../../../components/JsonEditor';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import { EssentialsPlanNote } from '../../components/EssentialsPlanNote';
import { EditFormLoader } from '../../EditFormLoader';
import { applicationsPaths, MANAGED_LOGIN_TABS } from '../applications-paths';
import {
  applicationsKeys,
  useAppClients,
  useCreateStyle,
  useCreateTerms,
  useSetUiCustomization,
  useStyles,
  useUiCustomization,
} from '../applications-queries';
import type { AppClientSummary, TermsName, UiCustomization } from '../applications-types';
import { TERMS_NAME_OPTIONS, termsTitle, validateTermsLink } from './terms-options';

const CSS_EDITOR_HEIGHT_PX = 360;
const TERMS_EXISTS_CODE = 'TermsExistsException';

function toClientOption(appClient: AppClientSummary): SelectProps.Option {
  return {
    value: appClient.clientId,
    label: appClient.clientName,
    description: appClient.clientId,
  };
}

function AppClientSelect({
  clients,
  selectedId,
  isLoading,
  errorText,
  description,
  onChange,
}: {
  clients: AppClientSummary[];
  selectedId: string | null;
  isLoading: boolean;
  errorText?: string;
  description: string;
  onChange: (clientId: string) => void;
}) {
  const options = clients.map(toClientOption);
  return (
    <FormField label="App client" description={description} errorText={errorText}>
      <Select
        selectedOption={options.find((option) => option.value === selectedId) ?? null}
        options={options}
        placeholder="Choose an app client"
        statusType={isLoading ? 'loading' : 'finished'}
        loadingText="Loading app clients"
        empty="No app clients"
        filteringType="auto"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

/** Built without a capture. The style starts from Cognito's own branding values. */
export function CreateStylePage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const clients = useAppClients(poolId);
  const styles = useStyles(poolId);
  const createStyle = useCreateStyle(poolId);
  const [clientId, setClientId] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const managedLoginPath = applicationsPaths.managedLogin(poolId);
  const failure = dialogFailure(createStyle.error, 'Failed to create style');
  const isLite = useUserPool(poolId).data?.tier === 'LITE';
  const styledClientIds = new Set(
    (styles.data ?? []).flatMap(({ appClients }) => appClients.map(({ clientId }) => clientId)),
  );
  const availableClients = (clients.data ?? []).filter(
    (appClient) => !styledClientIds.has(appClient.clientId),
  );
  const isLoading = clients.isPending || styles.isPending;
  const loadError = clients.error ?? styles.error;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!clientId) return;
    const clientName = availableClients.find((app) => app.clientId === clientId)?.clientName;
    createStyle.mutate(clientId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Style for ${clientName ?? clientId} created.` });
        navigate(managedLoginPath);
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create a style</Header>}
        actions={
          <FormActions
            submitLabel="Create style"
            isSubmitting={createStyle.isPending}
            isSubmitDisabled={isLoading || isLite || availableClients.length === 0}
            onCancel={() => navigate(managedLoginPath)}
          />
        }
      >
        <SpaceBetween size="l">
          {loadError && (
            <ResourceErrorAlert
              error={loadError}
              resourceLabel="app clients"
              onRetry={() => {
                void clients.refetch();
                void styles.refetch();
              }}
            />
          )}
          {!isLoading && !loadError && availableClients.length === 0 && (
            <Alert type="info" header="No app client without a style">
              Each app client can have one style, and every app client of this user pool has one.{' '}
              <RouterLink href={applicationsPaths.createAppClient(poolId)}>
                Create app client
              </RouterLink>
            </Alert>
          )}
          {isLite && (
            <Alert type="info" header="This user pool is on the Lite plan">
              <EssentialsPlanNote poolId={poolId} />
            </Alert>
          )}
          <Container header={<Header variant="h2">Style</Header>}>
            <AppClientSelect
              clients={availableClients}
              selectedId={clientId}
              isLoading={isLoading}
              description="Choose the app client that the style applies to. Each app client can have one style. The style starts with the branding that Cognito provides."
              errorText={hasSubmitted && !clientId ? 'Choose an app client.' : undefined}
              onChange={setClientId}
            />
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. Cognito accepts link documents in the default language only here. */
export function CreateTermsPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const clients = useAppClients(poolId);
  const createTerms = useCreateTerms(poolId);
  const [clientId, setClientId] = useState<string | null>(null);
  const [termsName, setTermsName] = useState<TermsName>('terms-of-use');
  const [link, setLink] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // An app client holds one document of each kind
  const rejection =
    createTerms.error?.code === TERMS_EXISTS_CODE ? createTerms.error.message : undefined;
  const failure = rejection
    ? undefined
    : dialogFailure(createTerms.error, 'Failed to create terms document');
  const managedLoginPath = applicationsPaths.managedLogin(poolId);
  const linkError = hasSubmitted ? validateTermsLink(link) : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!clientId || validateTermsLink(link)) return;
    createTerms.mutate(
      { clientId, termsName, link: link.trim() },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${termsTitle(termsName)} document created.` });
          navigate(managedLoginPath);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create terms document</Header>}
        actions={
          <FormActions
            submitLabel="Create terms document"
            isSubmitting={createTerms.isPending}
            onCancel={() => navigate(managedLoginPath)}
          />
        }
      >
        <SpaceBetween size="l">
          {clients.error && (
            <ResourceErrorAlert
              error={clients.error}
              resourceLabel="app clients"
              onRetry={() => void clients.refetch()}
            />
          )}
          <Container header={<Header variant="h2">Terms document</Header>}>
            <SpaceBetween size="l">
              <AppClientSelect
                clients={clients.data ?? []}
                selectedId={clientId}
                isLoading={clients.isPending}
                description="Managed login links to the document from the sign-up page of this app client."
                errorText={hasSubmitted && !clientId ? 'Choose an app client.' : undefined}
                onChange={setClientId}
              />
              <FormField
                label="Document type"
                description="An app client can have one document of each type."
                errorText={rejection}
              >
                <RadioGroup
                  ariaLabel="Document type"
                  value={termsName}
                  items={TERMS_NAME_OPTIONS.map((option) => ({ ...option }))}
                  onChange={({ detail }) => setTermsName(detail.value as TermsName)}
                />
              </FormField>
              <FormField
                label="Link URL"
                description="The address of your document."
                errorText={linkError}
              >
                <Input
                  value={link}
                  placeholder="https://"
                  inputMode="url"
                  onChange={({ detail }) => setLink(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function EditHostedUiForm({ poolId, opened }: { poolId: string; opened: UiCustomization }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const setUiCustomization = useSetUiCustomization(poolId);
  const loaded = useLoadedState(applicationsKeys.uiCustomization(poolId), opened);
  const [css, setCss] = useState(opened.css);
  const tabPath = applicationsPaths.managedLogin(poolId, MANAGED_LOGIN_TABS.hostedUi);
  const failure = saveFailure(
    setUiCustomization.error,
    'Failed to update the hosted UI customization',
  );

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (css === loaded.state.css) {
      navigate(tabPath);
      return;
    }
    setUiCustomization.mutate(
      { css, loaded: loaded.state.css },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Hosted UI (classic) customization updated.' });
          navigate(tabPath);
        },
        onError: (error) => loaded.reloadAfter(error),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit Hosted UI (classic) customization</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={setUiCustomization.isPending}
            onCancel={() => navigate(tabPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="Style the classic hosted UI of every app client with Cognito's customizable classes, such as .banner-customizable and .submitButton-customizable."
              >
                CSS
              </Header>
            }
          >
            <JsonEditor
              value={css}
              onChange={setCss}
              ariaLabel="CSS"
              language="text"
              height={CSS_EDITOR_HEIGHT_PX}
            />
          </Container>
          {loaded.hasChanged && (
            <ChangedElsewhereAlert setting="The CSS">
              Save again to replace the new CSS with yours, or cancel to see it.
            </ChangedElsewhereAlert>
          )}
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. Saves through SetUICustomization with ClientId ALL. */
export function EditHostedUiPage() {
  const { poolId = '' } = useParams();
  return (
    <EditFormLoader query={useUiCustomization(poolId)} resourceLabel="hosted UI customization">
      {(opened) => <EditHostedUiForm poolId={poolId} opened={opened} />}
    </EditFormLoader>
  );
}
