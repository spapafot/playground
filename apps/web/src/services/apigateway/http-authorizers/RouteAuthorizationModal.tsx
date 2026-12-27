import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { apigatewayKeys } from '../apigateway-queries';
import type { HttpRoute } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  buildRouteAuthorization,
  formatAuthorizerKind,
  formatRouteAuthorization,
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

/** For a save that was refused: the authorization that is stored now. */
function describeAuthorization(route: HttpRoute, authorizers: readonly HttpAuthorizer[]): string {
  const scopes = route.authorizationScopes.join(', ');
  const current = formatRouteAuthorization(route, authorizers);
  return scopes ? `It is now ${current} with the scopes ${scopes}.` : `It is now ${current}.`;
}

/** Built without a capture: the console attaches authorizers from a panel next to the route tree. */
export function RouteAuthorizationModal({
  apiId,
  route,
  authorizers,
  onDismiss,
}: RouteAuthorizationModalProps) {
  const flash = useFormFlash('apigateway-http-authorizers-route-authorization-modal');
  const setAuthorization = useSetRouteAuthorization(apiId);
  const { state, hasChanged, reloadAfter } = useLoadedState<HttpRoute[]>(
    apigatewayKeys.httpRoutes(apiId),
    [route],
  );
  const stored = state.find((item) => item.id === route.id) ?? route;
  const [opened] = useState(() => ({
    choice: routeAuthorizationChoice(route),
    scopes: route.authorizationScopes.join('\n'),
  }));
  const [choice, setChoice] = useState(opened.choice);
  const [scopes, setScopes] = useState(opened.scopes);
  const options = buildOptions(authorizers);
  const flatOptions = options.flatMap((option) =>
    'options' in option ? option.options : [option],
  );
  const chosenAuthorizer = authorizers.find((authorizer) => authorizer.id === choice);

  function save(): void {
    const loaded = buildRouteAuthorization(opened.choice, opened.scopes, authorizers);
    const edited = buildRouteAuthorization(choice, scopes, authorizers);
    if (!hasChanged && Object.keys(changedFields(loaded, edited)).length === 0) {
      onDismiss();
      return;
    }
    const { authorizationType, authorizerId, authorizationScopes } = stored;
    const input = {
      ...edited,
      loaded: { authorizationType, authorizerId, scopes: authorizationScopes },
    };
    setAuthorization.mutate(
      { routeId: route.id, input },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated the authorization of ${route.routeKey}.`);
          onDismiss();
        },
        onError: (error) => void reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header={`Edit authorization of ${route.routeKey}`}
      saveLabel="Save"
      saving={setAuthorization.isPending}
      error={saveFailure(
        setAuthorization.error,
        `Failed to update the authorization of ${route.routeKey}`,
      )}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting={`The authorization of ${route.routeKey}`}>
            {describeAuthorization(stored, authorizers)} Saving again replaces it with yours.
          </ChangedElsewhereAlert>
        )}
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
    </FormModal>
  );
}
