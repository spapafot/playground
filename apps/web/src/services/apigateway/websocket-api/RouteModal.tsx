import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { formatWebSocketIntegration } from './websocket-format';
import { RouteIntegrationFields } from './RouteIntegrationFields';
import {
  createRouteDraft,
  hasErrors,
  type RouteDraft,
  type RouteErrors,
  toIntegrationInput,
  toRouteDraft,
  toRouteInput,
  validateIntegration,
  validateRouteKey,
} from './websocket-model';
import {
  useCreateWebSocketRoute,
  useLoadedRoute,
  useUpdateWebSocketRoute,
} from './websocket-queries';
import type { UpdateWebSocketRouteInput, WebSocketRoute } from './websocket-types';

interface RouteModalProps {
  apiId: string;
  /** The route to change; without one the modal creates a route. */
  route: WebSocketRoute | null;
  takenKeys: readonly string[];
  onDismiss: () => void;
}

/** What the user changed since the dialog was opened. */
function draftChanges(opened: RouteDraft, draft: RouteDraft) {
  const partsOf = ({ integration, twoWay }: RouteDraft) => ({ integration, twoWay });
  return changedFields(partsOf(opened), partsOf(draft));
}

/** A stored function can hold a stage variable, which the dialog does not offer but keeps. */
function integrationErrors(opened: RouteDraft, { integration, routeKey }: RouteDraft): RouteErrors {
  const errors = validateIntegration(integration, routeKey);
  const { functionArn } = opened.integration;
  return functionArn && functionArn === integration.functionArn
    ? { ...errors, function: undefined }
    : errors;
}

/** Built without a capture: create a route, or change the integration of one. */
export function RouteModal({ apiId, route, takenKeys, onDismiss }: RouteModalProps) {
  const flash = useFormFlash('apigateway-websocket-api-route-modal');
  const createRoute = useCreateWebSocketRoute(apiId);
  const updateRoute = useUpdateWebSocketRoute(apiId);
  const isNew = route === null;
  const { loadedRoute, hasChanged, reloadAfter } = useLoadedRoute(apiId, route);
  const [opened] = useState<RouteDraft>(() => (route ? toRouteDraft(route) : createRouteDraft('')));
  const [draft, setDraft] = useState(opened);
  const [showErrors, setShowErrors] = useState(false);
  const changes = draftChanges(opened, draft);
  const formErrors: RouteErrors = {
    ...(isNew && { routeKey: validateRouteKey(draft.routeKey.trim(), takenKeys) }),
    // An integration that stays as it is needs no check, also when the form cannot show it
    ...((isNew || changes.integration) && integrationErrors(opened, draft)),
  };
  const errors = showErrors ? formErrors : {};
  const isPending = createRoute.isPending || updateRoute.isPending;

  function submit(): void {
    setShowErrors(true);
    if (hasErrors(formErrors)) return;
    if (isNew) {
      const input = toRouteInput(draft);
      createRoute.mutate(input, {
        onSuccess: () => {
          flash.reportSuccess(`Successfully created route ${input.routeKey}.`);
          onDismiss();
        },
      });
      return;
    }
    if (Object.keys(changes).length === 0) {
      onDismiss();
      return;
    }
    const input: UpdateWebSocketRouteInput = {
      ...(changes.integration && {
        integration: toIntegrationInput(changes.integration),
        loaded: loadedRoute?.integration ?? null,
      }),
      ...(changes.twoWay !== undefined && { twoWay: changes.twoWay }),
    };
    updateRoute.mutate(
      { routeId: route.id, input },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated route ${route.routeKey}.`);
          onDismiss();
        },
        onError: (error) => void reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      size="medium"
      header={isNew ? 'Create route' : `Edit route ${route.routeKey}`}
      saveLabel={isNew ? 'Create route' : undefined}
      saving={isPending}
      error={saveFailure(
        createRoute.error ?? updateRoute.error,
        `Failed to ${isNew ? 'create' : 'update'} route ${draft.routeKey.trim()}`,
      )}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting="The integration of this route">
            It is now {formatWebSocketIntegration(loadedRoute?.integration ?? null)}. Saving again
            replaces it with yours.
          </ChangedElsewhereAlert>
        )}
        {isNew && (
          <FormField
            label="Route key"
            description="$connect, $disconnect, $default, or a custom key that messages select with the route selection expression."
            errorText={errors.routeKey}
          >
            <Input
              value={draft.routeKey}
              placeholder="sendmessage"
              onChange={({ detail }) => setDraft({ ...draft, routeKey: detail.value })}
            />
          </FormField>
        )}
        <RouteIntegrationFields
          route={draft}
          errors={errors}
          onChange={(changes) => setDraft({ ...draft, ...changes })}
        />
      </SpaceBetween>
    </FormModal>
  );
}
