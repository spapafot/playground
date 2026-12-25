import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  useLoadedRoute,
  useSetConnectAuthorization,
  useWebSocketAuthorizers,
} from './websocket-queries';
import type {
  ConnectAuthorizationType,
  WebSocketAuthorizer,
  WebSocketRoute,
} from './websocket-types';

const AUTHORIZATION_ITEMS = [
  { value: 'NONE', label: 'None', description: 'Any client can connect.' },
  {
    value: 'AWS_IAM',
    label: 'IAM',
    description: 'Clients sign the connection request with AWS credentials.',
  },
  {
    value: 'CUSTOM',
    label: 'Lambda authorizer',
    description: 'A Lambda function decides whether the client may connect.',
  },
];

function toAuthorizationType(value: string): ConnectAuthorizationType {
  return value === 'AWS_IAM' || value === 'CUSTOM' ? value : 'NONE';
}

/** For a save that was refused: the authorization that is stored now. */
function describeAuthorization(
  route: WebSocketRoute,
  authorizers: readonly WebSocketAuthorizer[],
): string {
  const type = toAuthorizationType(route.authorizationType);
  const label = AUTHORIZATION_ITEMS.find((item) => item.value === type)?.label;
  const name = authorizers.find((item) => item.id === route.authorizerId)?.name;
  const apiKey = route.apiKeyRequired ? 'an API key is required' : 'no API key is required';
  return `It is now ${label}${name ? ` (${name})` : ''}, and ${apiKey}.`;
}

function authorizationOf({ authorizationType, authorizerId, apiKeyRequired }: WebSocketRoute) {
  return { authorizationType, authorizerId, apiKeyRequired };
}

/** Built without a capture: how the $connect route checks clients. Mount it only while open. */
export function ConnectAuthorizationModal({
  apiId,
  route,
  onDismiss,
}: {
  apiId: string;
  route: WebSocketRoute;
  onDismiss: () => void;
}) {
  const flash = useFormFlash('apigateway-websocket-api-connect-authorization-modal');
  const authorizers = useWebSocketAuthorizers(apiId);
  const setAuthorization = useSetConnectAuthorization(apiId);
  const { loadedRoute, hasChanged, reloadAfter } = useLoadedRoute(apiId, route);
  const [opened] = useState(() => authorizationOf(route));
  const [authorizationType, setAuthorizationType] = useState(() =>
    toAuthorizationType(route.authorizationType),
  );
  const [authorizerId, setAuthorizerId] = useState(route.authorizerId);
  const [apiKeyRequired, setApiKeyRequired] = useState(route.apiKeyRequired);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const authorizerError =
    authorizationType === 'CUSTOM' && !authorizerId ? 'Choose an authorizer.' : undefined;
  const options = (authorizers.data ?? []).map((authorizer) => ({
    value: authorizer.id,
    label: authorizer.name,
    description: authorizer.id,
  }));
  let statusType: 'loading' | 'error' | 'finished' = 'finished';
  if (authorizers.isPending) statusType = 'loading';
  else if (authorizers.isError) statusType = 'error';

  function save(): void {
    setHasSubmitted(true);
    if (authorizerError) return;
    const edited = {
      authorizationType,
      authorizerId: authorizationType === 'CUSTOM' ? authorizerId : null,
      apiKeyRequired,
    };
    if (!hasChanged && Object.keys(changedFields<object>(opened, edited)).length === 0) {
      onDismiss();
      return;
    }
    const input = { ...edited, loaded: authorizationOf(loadedRoute) };
    setAuthorization.mutate(
      { routeId: route.id, input },
      {
        onSuccess: () => {
          flash.reportSuccess('Successfully updated the authorization of $connect.');
          onDismiss();
        },
        onError: (error) => void reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header="Edit authorization"
      saving={setAuthorization.isPending}
      error={saveFailure(setAuthorization.error, 'Failed to update the authorization of $connect')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting="The authorization of $connect">
            {describeAuthorization(loadedRoute, authorizers.data ?? [])} Saving again replaces it
            with yours.
          </ChangedElsewhereAlert>
        )}
        <FormField
          label="Authorization"
          description="Applies to the $connect route, which every client passes when it connects. Stages without auto-deploy use it after their next deployment."
        >
          <RadioGroup
            value={authorizationType}
            items={AUTHORIZATION_ITEMS}
            ariaLabel="Authorization"
            onChange={({ detail }) => setAuthorizationType(toAuthorizationType(detail.value))}
          />
        </FormField>
        {authorizationType === 'CUSTOM' && (
          <FormField label="Authorizer" errorText={hasSubmitted ? authorizerError : undefined}>
            <Select
              selectedOption={options.find((option) => option.value === authorizerId) ?? null}
              options={options}
              placeholder="Choose an authorizer"
              ariaLabel="Authorizer"
              statusType={statusType}
              loadingText="Loading authorizers"
              errorText="The authorizers could not be loaded."
              empty="No authorizers. Create one on the Authorizers page."
              invalid={hasSubmitted && authorizerError !== undefined}
              onChange={({ detail }) => setAuthorizerId(detail.selectedOption.value ?? null)}
            />
          </FormField>
        )}
        <Checkbox
          checked={apiKeyRequired}
          description="Clients must send the key of a usage plan that has the stage, where the API key selection expression on the API settings page reads it."
          onChange={({ detail }) => setApiKeyRequired(detail.checked)}
        >
          API key required
        </Checkbox>
      </SpaceBetween>
    </FormModal>
  );
}
