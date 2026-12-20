import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { functionNameFromArn } from '../apigateway-format';
import { AuthorizerModal } from './AuthorizerModal';
import { WebSocketApiLayout } from './WebSocketApiLayout';
import { formatIdentitySource } from './websocket-authorizer-model';
import {
  useDeleteWebSocketAuthorizer,
  useWebSocketAuthorizers,
  useWebSocketRoutes,
} from './websocket-queries';
import type { WebSocketAuthorizer } from './websocket-types';

/** The dialogs keep their authorizer, so they outlive the row the refreshed list drops. */
type OpenModal =
  | { kind: 'create' }
  | { kind: 'edit'; authorizer: WebSocketAuthorizer }
  | { kind: 'delete'; authorizer: WebSocketAuthorizer }
  | null;

/**
 * Built without a capture: the API's Lambda authorizers. Only the $connect route uses one, chosen
 * with "Edit authorization" on the Routes page.
 */
export function WebSocketAuthorizersPage() {
  const apiId = useParams().apiId ?? '';
  const authorizers = useWebSocketAuthorizers(apiId);
  const routes = useWebSocketRoutes(apiId);
  const deleteAuthorizer = useDeleteWebSocketAuthorizer(apiId);
  const [modal, setModal] = useState<OpenModal>(null);
  const connectAuthorizerId = (routes.data ?? []).find(
    (route) => route.routeKey === '$connect' && route.authorizationType === 'CUSTOM',
  )?.authorizerId;

  function otherNames(except?: WebSocketAuthorizer): string[] {
    return (authorizers.data ?? [])
      .filter((authorizer) => authorizer.id !== except?.id)
      .map((authorizer) => authorizer.name);
  }

  return (
    <WebSocketApiLayout apiId={apiId}>
      {() => (
        <>
          <ResourceTable<WebSocketAuthorizer>
            title="Authorizers"
            description="A Lambda authorizer decides whether a client may connect. Attach one to the $connect route on the Routes page."
            query={authorizers}
            isSelectable
            getKey={(authorizer) => authorizer.id}
            getName={(authorizer) => authorizer.name}
            getSearchTexts={(authorizer) => [authorizer.name, authorizer.functionArn ?? '']}
            columnDefinitions={[
              {
                id: 'name',
                header: 'Name',
                cell: (authorizer) => authorizer.name,
                isRowHeader: true,
              },
              { id: 'id', header: 'Authorizer ID', cell: (authorizer) => authorizer.id },
              {
                id: 'function',
                header: 'Lambda function',
                cell: (authorizer) =>
                  authorizer.functionArn
                    ? functionNameFromArn(authorizer.functionArn)
                    : EMPTY_VALUE,
              },
              {
                id: 'identitySources',
                header: 'Identity sources',
                cell: (authorizer) =>
                  authorizer.identitySources.map(formatIdentitySource).join(', ') || EMPTY_VALUE,
              },
              {
                id: 'usedBy',
                header: 'Used by',
                cell: (authorizer) =>
                  authorizer.id === connectAuthorizerId ? '$connect' : EMPTY_VALUE,
              },
            ]}
            emptyTitle="No authorizers"
            emptyDescription="Create an authorizer to check clients before they connect."
            renderActions={(selected) => (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => selected && setModal({ kind: 'delete', authorizer: selected })}
                >
                  Delete
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() => selected && setModal({ kind: 'edit', authorizer: selected })}
                >
                  Edit
                </Button>
                <Button variant="primary" onClick={() => setModal({ kind: 'create' })}>
                  Create authorizer
                </Button>
              </SpaceBetween>
            )}
          />
          {modal?.kind === 'create' && (
            <AuthorizerModal
              apiId={apiId}
              takenNames={otherNames()}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'edit' && (
            <AuthorizerModal
              apiId={apiId}
              authorizer={modal.authorizer}
              takenNames={otherNames(modal.authorizer)}
              onDismiss={() => setModal(null)}
            />
          )}
          {modal?.kind === 'delete' && (
            <DeleteResourceModal
              resourceType="authorizer"
              name={modal.authorizer.name}
              deletion={deleteAuthorizer}
              variables={modal.authorizer.id}
              onDismiss={() => setModal(null)}
            >
              API Gateway refuses to delete an authorizer that the $connect route uses.
            </DeleteResourceModal>
          )}
        </>
      )}
    </WebSocketApiLayout>
  );
}
