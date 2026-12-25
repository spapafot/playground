import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { useNotifications } from '../../../../shell/notifications';
import { applicationsPaths } from '../applications-paths';
import {
  applicationsKeys,
  useIdentityProviderOptions,
  useUpdateAppClient,
} from '../applications-queries';
import type { AppClientDetail, OAuthFlow } from '../applications-types';
import {
  COGNITO_PROVIDER,
  identityProviderLabel,
  OAUTH_FLOW_OPTIONS,
  RETURN_URL_CONSTRAINT,
  STANDARD_SCOPE_OPTIONS,
} from './app-client-options';
import { AppClientLoader } from './AppClientLoader';
import { CustomScopesField } from './CustomScopesField';
import { toClientChanges } from './client-changes';
import {
  hasLoginPagesErrors,
  type LoginPagesErrors,
  type LoginPagesFormState,
  loginPagesFromDetail,
  toLoginPagesSettings,
  validateLoginPageChanges,
} from './login-pages-form';
import { UrlListEditor } from './UrlListEditor';

const NO_ERRORS: LoginPagesErrors = { callbackUrlItems: [], logoutUrlItems: [] };

/** Toggles a value in a list and keeps the options' order. */
function toggled<Value extends string>(
  options: readonly { value: Value }[],
  selected: readonly Value[],
  value: Value,
  checked: boolean,
): Value[] {
  const next = checked ? [...selected, value] : selected.filter((item) => item !== value);
  const optionValues = options.map((option) => option.value);
  const known = optionValues.filter((option) => next.includes(option));
  return [...known, ...next.filter((item) => !optionValues.includes(item))];
}

function IdentityProvidersField({
  poolId,
  selected,
  onChange,
}: {
  poolId: string;
  selected: string[];
  onChange: (providers: string[]) => void;
}) {
  const { data: providers, error, isPending } = useIdentityProviderOptions(poolId);
  const names = [COGNITO_PROVIDER, ...(providers ?? []).map((provider) => provider.providerName)];
  // A provider the client names but the pool no longer has stays visible, so it can be removed
  const allNames = [...names, ...selected.filter((name) => !names.includes(name))];
  const options = allNames.map((name) => ({ value: name, label: identityProviderLabel(name) }));
  return (
    <FormField
      label="Identity providers"
      description="Choose the identity providers that users of this app client can sign in with."
    >
      <Multiselect
        selectedOptions={options.filter((option) => selected.includes(option.value))}
        options={options}
        placeholder="Select identity providers"
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading identity providers"
        errorText={error ? `Failed to load identity providers: ${error.message}` : undefined}
        onChange={({ detail }) =>
          onChange(detail.selectedOptions.flatMap((option) => (option.value ? [option.value] : [])))
        }
      />
    </FormField>
  );
}

interface EditLoginPagesFormProps {
  poolId: string;
  appClient: AppClientDetail;
}

function EditLoginPagesForm({ poolId, appClient }: EditLoginPagesFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateAppClient = useUpdateAppClient(poolId, appClient.clientId);
  const loaded = useLoadedState(applicationsKeys.appClient(poolId, appClient.clientId), appClient);
  const openedState = loginPagesFromDetail(appClient);
  const [state, setState] = useState<LoginPagesFormState>(openedState);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const hasSecret = appClient.clientSecret !== null;
  const validation = validateLoginPageChanges(openedState, state, hasSecret);
  const errors = hasSubmitted ? validation : NO_ERRORS;
  const detailPath = applicationsPaths.appClient(poolId, appClient.clientId);
  const failure = saveFailure(updateAppClient.error, 'Failed to update the login pages');

  function update(changes: Partial<LoginPagesFormState>): void {
    setState((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasLoginPagesErrors(validation)) return;
    const changes = toClientChanges(
      toLoginPagesSettings(openedState),
      toLoginPagesSettings(state),
      loaded.state,
    );
    if (!changes) {
      navigate(detailPath);
      return;
    }
    updateAppClient.mutate(changes, {
      onError: (error) => loaded.reloadAfter(error),
      onSuccess: () => {
        notify({ type: 'success', content: `Login pages of ${appClient.clientName} updated.` });
        navigate(detailPath);
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit login pages</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateAppClient.isPending}
            onCancel={() => navigate(detailPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="The OAuth 2.0 settings that the managed login pages and the authorization server use for this app client."
              >
                Login pages
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Allowed callback URLs"
                description="Cognito redirects users to one of these URLs after they sign in."
                constraintText={RETURN_URL_CONSTRAINT}
                errorText={errors.callbackUrls}
                stretch
              >
                <UrlListEditor
                  itemLabel="Callback URL"
                  urls={state.callbackUrls}
                  itemErrors={errors.callbackUrlItems}
                  onChange={(callbackUrls) => update({ callbackUrls })}
                />
              </FormField>
              <FormField
                label="Allowed sign-out URLs - optional"
                description="Cognito redirects users to one of these URLs after they sign out."
                stretch
              >
                <UrlListEditor
                  itemLabel="Sign-out URL"
                  urls={state.logoutUrls}
                  itemErrors={errors.logoutUrlItems}
                  onChange={(logoutUrls) => update({ logoutUrls })}
                />
              </FormField>
              <IdentityProvidersField
                poolId={poolId}
                selected={state.identityProviders}
                onChange={(identityProviders) => update({ identityProviders })}
              />
              <FormField
                label="OAuth 2.0 grant types"
                description="Choose how this app client gets tokens. Without a grant type the client does not use OAuth 2.0."
                errorText={errors.oauthFlows}
              >
                <SpaceBetween size="xs">
                  {OAUTH_FLOW_OPTIONS.map((option) => (
                    <Checkbox
                      key={option.value}
                      checked={state.oauthFlows.includes(option.value)}
                      onChange={({ detail }) =>
                        update({
                          oauthFlows: toggled<OAuthFlow>(
                            OAUTH_FLOW_OPTIONS,
                            state.oauthFlows,
                            option.value,
                            detail.checked,
                          ),
                        })
                      }
                    >
                      {option.label}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
              <FormField
                label="OpenID Connect scopes"
                description="Choose the attributes and API access that tokens from this app client grant."
                errorText={errors.scopes}
              >
                <SpaceBetween size="xs">
                  {STANDARD_SCOPE_OPTIONS.map((option) => (
                    <Checkbox
                      key={option.value}
                      checked={state.standardScopes.includes(option.value)}
                      onChange={({ detail }) =>
                        update({
                          standardScopes: toggled(
                            STANDARD_SCOPE_OPTIONS,
                            state.standardScopes,
                            option.value,
                            detail.checked,
                          ),
                        })
                      }
                    >
                      {option.label}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
              <CustomScopesField
                poolId={poolId}
                label="Custom scopes - optional"
                description="Scopes from the resource servers of this user pool."
                selectedScopes={state.customScopes}
                onChange={(customScopes) => update({ customScopes })}
              />
            </SpaceBetween>
          </Container>
          {loaded.hasChanged && (
            <ChangedElsewhereAlert setting="The grant types or scopes">
              Save again to replace the OAuth 2.0 grant types and all scopes with the ones on this
              page, or cancel to see them.
            </ChangedElsewhereAlert>
          )}
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. Saves through updateUserPoolClient, so the other settings stay. */
export function EditLoginPagesPage() {
  const { poolId = '', clientId = '' } = useParams();
  return (
    <AppClientLoader poolId={poolId} clientId={clientId}>
      {(appClient) => <EditLoginPagesForm poolId={poolId} appClient={appClient} />}
    </AppClientLoader>
  );
}
