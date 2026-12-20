import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { RouteIntegrationFields } from './RouteIntegrationFields';
import {
  createRouteDraft,
  hasErrors,
  type RouteDraft,
  type RouteErrors,
  toRouteDraft,
  toRouteInput,
  validateIntegration,
  validateRouteKey,
} from './websocket-model';
import { useCreateWebSocketRoute, useUpdateWebSocketRoute } from './websocket-queries';
import type { WebSocketRoute } from './websocket-types';

interface RouteModalProps {
  apiId: string;
  /** The route to change; without one the modal creates a route. */
  route: WebSocketRoute | null;
  takenKeys: readonly string[];
  onDismiss: () => void;
}

function validate(draft: RouteDraft, takenKeys: readonly string[], isNew: boolean): RouteErrors {
  return {
    routeKey: isNew ? validateRouteKey(draft.routeKey.trim(), takenKeys) : undefined,
    ...validateIntegration(draft.integration, draft.routeKey),
  };
}

/** Built without a capture: create a route, or change the integration of one. */
export function RouteModal({ apiId, route, takenKeys, onDismiss }: RouteModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRoute = useCreateWebSocketRoute(apiId);
  const updateRoute = useUpdateWebSocketRoute(apiId);
  const isNew = route === null;
  const [draft, setDraft] = useState<RouteDraft>(() =>
    route ? toRouteDraft(route) : createRouteDraft(''),
  );
  const [showErrors, setShowErrors] = useState(false);
  const errors = showErrors ? validate(draft, takenKeys, isNew) : {};
  const isPending = createRoute.isPending || updateRoute.isPending;

  function submit(): void {
    setShowErrors(true);
    if (hasErrors(validate(draft, takenKeys, isNew))) return;
    const input = toRouteInput(draft);
    const onError = (error: ApiError) =>
      reportError(error, `Failed to ${isNew ? 'create' : 'update'} route ${input.routeKey}`);
    if (isNew) {
      createRoute.mutate(input, {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created route ${input.routeKey}.` });
          onDismiss();
        },
        onError,
      });
      return;
    }
    updateRoute.mutate(
      { routeId: route.id, input: { integration: input.integration, twoWay: input.twoWay } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated route ${input.routeKey}.` });
          onDismiss();
        },
        onError,
      },
    );
  }

  return (
    <Modal
      visible
      size="medium"
      header={isNew ? 'Create route' : `Edit route ${route.routeKey}`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isPending} onClick={submit}>
              {isNew ? 'Create route' : 'Save changes'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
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
    </Modal>
  );
}
