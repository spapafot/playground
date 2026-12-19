import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import type { HttpRoute } from '../apigateway-types';
import {
  buildRouteAuthorization,
  formatAuthorizerKind,
  IAM_AUTHORIZATION,
  NO_AUTHORIZATION,
  routeAuthorizationChoice,
} from './http-authorizer-form-model';
import { useSetRouteAuthorization } from './http-authorizers-queries';
import type { HttpAuthorizer } from './http-authorizers-types';

interface RouteAuthorizationModalProps {
  apiId: string;
  route: HttpRoute;
  authorizers: readonly HttpAuthorizer[];
  onDismiss: () => void;
}

function buildOptions(authorizers: readonly HttpAuthorizer[]): SelectProps.Options {
  const fixed: SelectProps.Option[] = [
    { value: NO_AUTHORIZATION, label: 'None', description: 'Anyone can call the route.' },
    {
      value: IAM_AUTHORIZATION,
      label: 'IAM',
      description: 'Callers sign their requests with AWS credentials.',
    },
  ];
  if (authorizers.length === 0) return fixed;
  return [
    ...fixed,
    {
      label: 'Authorizers',
      options: authorizers.map((authorizer) => ({
        value: authorizer.id,
        label: authorizer.name,
        description: formatAuthorizerKind(authorizer),
      })),
    },
  ];
}

/** Built without a capture: the console attaches authorizers from a panel next to the route tree. */
export function RouteAuthorizationModal({
  apiId,
  route,
  authorizers,
  onDismiss,
}: RouteAuthorizationModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setAuthorization = useSetRouteAuthorization(apiId);
  const [choice, setChoice] = useState(() => routeAuthorizationChoice(route));
  const [scopes, setScopes] = useState(route.authorizationScopes.join('\n'));
  const options = buildOptions(authorizers);
  const flatOptions = options.flatMap((option) =>
    'options' in option ? option.options : [option],
  );
  const chosenAuthorizer = authorizers.find((authorizer) => authorizer.id === choice);

  function save(): void {
    setAuthorization.mutate(
      { routeId: route.id, input: buildRouteAuthorization(choice, scopes, authorizers) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the authorization of ${route.routeKey}.`,
          });
          onDismiss();
        },
        onError: (error) =>
          reportError(error, `Failed to update the authorization of ${route.routeKey}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={`Edit authorization of ${route.routeKey}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setAuthorization.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Authorization"
          description="How API Gateway checks a caller before it calls the route's integration."
        >
          <Select
            selectedOption={flatOptions.find((option) => option.value === choice) ?? null}
            options={options}
            ariaLabel="Authorization"
            onChange={({ detail }) => setChoice(detail.selectedOption.value ?? NO_AUTHORIZATION)}
          />
        </FormField>
        {chosenAuthorizer?.type === 'JWT' && (
          <FormField
            label={
              <>
                Authorization scopes - <i>optional</i>
              </>
            }
            description="The token must hold one of these scopes. Separate scopes with spaces or new lines."
          >
            <Textarea
              value={scopes}
              placeholder="orders.read"
              ariaLabel="Authorization scopes"
              onChange={({ detail }) => setScopes(detail.value)}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Modal>
  );
}
