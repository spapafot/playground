import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { ConnectAuthorizationModal } from './ConnectAuthorizationModal';
import { formatRequestModels } from './request-models-model';
import { RequestModelsModal } from './RequestModelsModal';
import { RouteModal } from './RouteModal';
import { WebSocketApiLayout } from './WebSocketApiLayout';
import { formatWebSocketIntegration } from './websocket-format';
import { canAnswer } from './websocket-model';
import {
  useDeleteWebSocketRoute,
  useWebSocketAuthorizers,
  useWebSocketRoutes,
} from './websocket-queries';
import type { WebSocketRoute } from './websocket-types';

/** The dialogs keep their route, so they outlive the row the refreshed list drops. */
type OpenModal =
  | { kind: 'create' }
  | { kind: 'edit'; route: WebSocketRoute }
  | { kind: 'authorization'; route: WebSocketRoute }
  | { kind: 'requestModels'; route: WebSocketRoute }
  | { kind: 'delete'; routeId: string; routeKey: string }
  | null;

/** Only $connect can ask for an API key, since the key comes with the connection request. */
function formatApiKey(route: WebSocketRoute): string {
  if (route.routeKey !== '$connect') return EMPTY_VALUE;
  return route.apiKeyRequired ? 'Required' : 'Not required';
}

/** Built without a capture: the API's routes and the integration each one invokes. */
export function WebSocketRoutesPage() {
  const apiId = useParams().apiId ?? '';
  const routes = useWebSocketRoutes(apiId);
  const authorizers = useWebSocketAuthorizers(apiId);
  const deleteRoute = useDeleteWebSocketRoute(apiId);
  const [modal, setModal] = useState<OpenModal>(null);

  function formatAuthorization(route: WebSocketRoute): string {
    if (route.authorizationType === 'AWS_IAM') return 'IAM';
    if (route.authorizationType !== 'CUSTOM')
      return route.routeKey === '$connect' ? 'None' : EMPTY_VALUE;
    const authorizer = authorizers.data?.find((item) => item.id === route.authorizerId);
    return authorizer?.name ?? route.authorizerId ?? 'Lambda authorizer';
  }

  return (
    <WebSocketApiLayout apiId={apiId}>
      {(api) => (
        <>
          <ResourceTable<WebSocketRoute>
            title="Routes"
            description={
              api
                ? `Messages pick their route with ${api.routeSelectionExpression}. Messages that match no route go to $default.`
                : undefined
            }
            query={routes}
            isSelectable
            getKey={(route) => route.id}
            getName={(route) => route.routeKey}
            getSearchTexts={(route) => [
              route.routeKey,
              formatWebSocketIntegration(route.integration),
            ]}
            columnDefinitions={[
              {
                id: 'routeKey',
                header: 'Route key',
                cell: (route) => route.routeKey,
                isRowHeader: true,
              },
              {
                id: 'integration',
                header: 'Integration',
                cell: (route) => formatWebSocketIntegration(route.integration),
              },
              {
                id: 'response',
                header: 'Route response',
                cell: (route) => (route.twoWay ? 'Sent to the client' : EMPTY_VALUE),
              },
              {
                id: 'authorization',
                header: 'Authorization',
                cell: formatAuthorization,
              },
              {
                id: 'apiKey',
                header: 'API key',
                cell: formatApiKey,
              },
              {
                id: 'requestModels',
                header: 'Request models',
                cell: (route) => formatRequestModels(route) ?? EMPTY_VALUE,
              },
            ]}
            emptyTitle="No routes"
            emptyDescription="Create a route to handle connections or messages."
            renderActions={(selected) => (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() =>
                    selected &&
                    setModal({
                      kind: 'delete',
                      routeId: selected.id,
                      routeKey: selected.routeKey,
                    })
                  }
                >
                  Delete
                </Button>
                <Button
                  disabled={selected?.routeKey !== '$connect'}
                  disabledReason={
                    selected ? 'Only the $connect route takes authorization.' : undefined
                  }
                  onClick={() => selected && setModal({ kind: 'authorization', route: selected })}
                >
                  Edit authorization
                </Button>
                <Button
                  disabled={!selected || !canAnswer(selected.routeKey)}
                  disabledReason={
                    selected
                      ? 'Connections and disconnections carry no message to check.'
                      : undefined
                  }
                  onClick={() => selected && setModal({ kind: 'requestModels', route: selected })}
                >
                  Edit request models
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() => selected && setModal({ kind: 'edit', route: selected })}
                >
                  Edit
                </Button>
                <Button variant="primary" onClick={() => setModal({ kind: 'create' })}>
                  Create route
                </Button>
              </SpaceBetween>
            )}
          />
          {(modal?.kind === 'create' || modal?.kind === 'edit') && (
            <RouteModal
              apiId={apiId}
              route={modal.kind === 'edit' ? modal.route : null}
              takenKeys={(routes.data ?? []).map((route) => route.routeKey)}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'authorization' && (
            <ConnectAuthorizationModal
              apiId={apiId}
              route={modal.route}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'requestModels' && (
            <RequestModelsModal
              apiId={apiId}
              route={modal.route}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'delete' && (
            <DeleteResourceModal
              resourceType="route"
              name={modal.routeKey}
              deletion={deleteRoute}
              variables={modal.routeId}
              onDismiss={() => setModal(null)}
            >
              The route and its integration are deleted. Stages without auto-deploy keep the route
              until their next deployment.
            </DeleteResourceModal>
          )}
        </>
      )}
    </WebSocketApiLayout>
  );
}
