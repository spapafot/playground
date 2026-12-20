import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useSetConnectAuthorization, useWebSocketAuthorizers } from './websocket-queries';
import type { ConnectAuthorizationType, WebSocketRoute } from './websocket-types';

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
  const { notify } = useNotifications();
  const reportError = useReportError();
  const authorizers = useWebSocketAuthorizers(apiId);
  const setAuthorization = useSetConnectAuthorization(apiId);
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
    setAuthorization.mutate(
      {
        routeId: route.id,
        input: {
          authorizationType,
          authorizerId: authorizationType === 'CUSTOM' ? authorizerId : null,
          apiKeyRequired,
        },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: 'Successfully updated the authorization of $connect.',
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update the authorization of $connect'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Edit authorization"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setAuthorization.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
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
    </Modal>
  );
}
