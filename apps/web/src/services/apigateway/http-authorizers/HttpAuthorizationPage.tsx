import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { useHttpRoutes } from '../apigateway-queries';
import type { HttpRoute } from '../apigateway-types';
import { HttpApiLayout } from '../http-api/HttpApiLayout';
import {
  formatAuthorizerKind,
  formatAuthorizerTarget,
  formatRouteAuthorization,
} from './http-authorizer-form-model';
import { useDeleteHttpAuthorizer, useHttpAuthorizers } from './http-authorizers-queries';
import type { HttpAuthorizer } from './http-authorizers-types';
import { RouteAuthorizationModal } from './RouteAuthorizationModal';

const ATTACH_TAB = 'attach';
const MANAGE_TAB = 'manage';
const TAB_PARAM = 'tab';

/** The modals keep their item, so they outlive the row a refreshed list drops. */
type OpenModal =
  { kind: 'attach'; route: HttpRoute } | { kind: 'delete'; authorizer: HttpAuthorizer } | null;

function AttachTab({ apiId, onEdit }: { apiId: string; onEdit: (route: HttpRoute) => void }) {
  const routes = useHttpRoutes(apiId);
  const authorizers = useHttpAuthorizers(apiId).data ?? [];
  return (
    <ResourceTable<HttpRoute>
      title="Routes"
      variant="container"
      query={routes}
      isSelectable
      getKey={(route) => route.id}
      getName={(route) => route.routeKey}
      getSearchTexts={(route) => [route.routeKey]}
      description="Choose a route to change who may call it."
      columnDefinitions={[
        {
          id: 'route',
          header: 'Route',
          cell: (route) => route.routeKey,
          sortingField: 'routeKey',
          isRowHeader: true,
        },
        {
          id: 'authorization',
          header: 'Authorization',
          cell: (route) => formatRouteAuthorization(route, authorizers),
        },
        {
          id: 'scopes',
          header: 'Authorization scopes',
          cell: (route) => route.authorizationScopes.join(', ') || EMPTY_VALUE,
        },
      ]}
      emptyTitle="No routes"
      emptyDescription="Create a route to attach an authorizer to it."
      renderActions={(selected) => (
        <Button variant="primary" disabled={!selected} onClick={() => selected && onEdit(selected)}>
          Edit authorization
        </Button>
      )}
    />
  );
}

function ManageTab({
  apiId,
  onDelete,
}: {
  apiId: string;
  onDelete: (authorizer: HttpAuthorizer) => void;
}) {
  const navigate = useNavigate();
  const query = useHttpAuthorizers(apiId);
  const createButton = (
    <Button variant="primary" onClick={() => navigate(apigatewayPaths.httpCreateAuthorizer(apiId))}>
      Create authorizer
    </Button>
  );
  return (
    <ResourceTable<HttpAuthorizer>
      title="Authorizers"
      variant="container"
      query={query}
      isSelectable
      getKey={(authorizer) => authorizer.id}
      getName={(authorizer) => authorizer.name}
      getSearchTexts={(authorizer) => [authorizer.name, authorizer.id]}
      description="JWT authorizers check tokens from an issuer such as a Cognito user pool. Lambda authorizers call a function."
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (authorizer) => authorizer.name,
          sortingField: 'name',
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: formatAuthorizerKind },
        {
          id: 'target',
          header: 'Issuer or function',
          cell: (authorizer) => formatAuthorizerTarget(authorizer) || EMPTY_VALUE,
        },
        {
          id: 'source',
          header: 'Identity source',
          cell: (authorizer) => authorizer.identitySources.join(', ') || EMPTY_VALUE,
        },
        { id: 'id', header: 'Authorizer ID', cell: (authorizer) => authorizer.id },
      ]}
      emptyTitle="No authorizers"
      emptyDescription="Create an authorizer to control who may call the API's routes."
      emptyAction={createButton}
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <Button disabled={!selected} onClick={() => selected && onDelete(selected)}>
            Delete
          </Button>
          <Button
            disabled={!selected}
            onClick={() =>
              selected && navigate(apigatewayPaths.httpEditAuthorizer(apiId, selected.id))
            }
          >
            Edit
          </Button>
          {createButton}
        </SpaceBetween>
      )}
    />
  );
}

function AuthorizationContent({ apiId }: { apiId: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get(TAB_PARAM) === MANAGE_TAB ? MANAGE_TAB : ATTACH_TAB;
  const authorizers = useHttpAuthorizers(apiId).data ?? [];
  const deletion = useDeleteHttpAuthorizer(apiId);
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) =>
          setSearchParams(detail.activeTabId === MANAGE_TAB ? { [TAB_PARAM]: MANAGE_TAB } : {}, {
            replace: true,
          })
        }
        tabs={[
          {
            id: ATTACH_TAB,
            label: 'Attach authorizers to routes',
            content: (
              <AttachTab apiId={apiId} onEdit={(route) => setModal({ kind: 'attach', route })} />
            ),
          },
          {
            id: MANAGE_TAB,
            label: 'Manage authorizers',
            content: (
              <ManageTab
                apiId={apiId}
                onDelete={(authorizer) => setModal({ kind: 'delete', authorizer })}
              />
            ),
          },
        ]}
      />
      {modal?.kind === 'attach' && (
        <RouteAuthorizationModal
          apiId={apiId}
          route={modal.route}
          authorizers={authorizers}
          onDismiss={() => setModal(null)}
        />
      )}
      {modal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="authorizer"
          name={modal.authorizer.name}
          deletion={deletion}
          variables={modal.authorizer.id}
          onDismiss={() => setModal(null)}
        >
          Routes that use the authorizer have to be changed first.
        </DeleteResourceModal>
      )}
    </>
  );
}

/** Built without a capture: the console's two tabs, with tables instead of the route tree. */
export function HttpAuthorizationPage() {
  const apiId = useParams().apiId ?? '';
  return (
    <HttpApiLayout apiId={apiId} title="Authorization">
      {() => <AuthorizationContent apiId={apiId} />}
    </HttpApiLayout>
  );
}
