import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { formatIntegrationTarget } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import {
  useDeleteRoute,
  useHttpIntegrations,
  useHttpRoutes,
  useUpdateRoute,
} from '../apigateway-queries';
import type { HttpIntegration, HttpRoute } from '../apigateway-types';
import { formatRouteAuthorization } from '../http-authorizers/http-authorizer-form-model';
import { useHttpAuthorizers } from '../http-authorizers/http-authorizers-queries';
import type { HttpAuthorizer } from '../http-authorizers/http-authorizers-types';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { useFormFlash } from '../../../shell/use-form-flash';
import { HttpApiLayout } from './HttpApiLayout';

function IntegrationCell({ integration }: { integration: HttpIntegration | undefined }) {
  if (!integration) return <>{EMPTY_VALUE}</>;
  if (integration.kind === 'lambda' && integration.functionName) {
    return (
      <RouterLink href={apigatewayPaths.lambdaFunction(integration.functionName)}>
        {formatIntegrationTarget(integration)}
      </RouterLink>
    );
  }
  return <>{formatIntegrationTarget(integration)}</>;
}

function buildColumns(
  integrationsById: Map<string, HttpIntegration>,
  authorizers: readonly HttpAuthorizer[],
): TableProps.ColumnDefinition<HttpRoute>[] {
  return [
    {
      id: 'route',
      header: 'Route',
      cell: (route) => route.routeKey,
      sortingField: 'routeKey',
      isRowHeader: true,
    },
    {
      id: 'integration',
      header: 'Integration',
      cell: (route) => (
        <IntegrationCell
          integration={route.integrationId ? integrationsById.get(route.integrationId) : undefined}
        />
      ),
    },
    {
      id: 'authorization',
      header: 'Authorization',
      cell: (route) => formatRouteAuthorization(route, authorizers),
    },
    { id: 'id', header: 'Route ID', cell: (route) => route.id, sortingField: 'id' },
  ];
}

function matchesRoute(route: HttpRoute, filteringText: string): boolean {
  return route.routeKey.toLowerCase().includes(filteringText.trim().toLowerCase());
}

function RoutesTable({ apiId }: { apiId: string }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-http-api-routes-table');
  const routes = useHttpRoutes(apiId);
  const integrations = useHttpIntegrations(apiId);
  const authorizers = useHttpAuthorizers(apiId);
  const deleteRoute = useDeleteRoute(apiId);
  const updateRoute = useUpdateRoute(apiId);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingRoute, setDeletingRoute] = useState<HttpRoute | null>(null);
  const integrationsById = new Map(
    (integrations.data ?? []).map((integration) => [integration.id, integration]),
  );
  const createButton = (
    <Button onClick={() => navigate(apigatewayPaths.httpCreateRoute(apiId))}>Create</Button>
  );

  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(
    routes.data ?? [],
    {
      filtering: {
        filteringFunction: matchesRoute,
        empty: (
          <EmptyState
            title="No routes"
            description="Create a route to expose an integration."
            action={createButton}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No routes match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: { defaultState: { sortingColumn: { sortingField: 'routeKey' } } },
      selection: { trackBy: 'id' },
    },
  );
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  const selectedRoute = routes.data?.find((route) => route.id === selectedId);

  function detachIntegration(route: HttpRoute): void {
    updateRoute.mutate(
      { routeId: route.id, input: { integrationId: null } },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully detached the integration from ${route.routeKey}.`);
          actions.setSelectedItems([]);
        },
        onError: (error) => flash.reportFailure(error, `Failed to detach the integration`),
      },
    );
  }

  function confirmDelete(route: HttpRoute): void {
    deleteRoute.mutate(route.id, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully deleted route ${route.routeKey}.`);
        actions.setSelectedItems([]);
      },
      onError: (error) => flash.reportFailure(error, `Failed to delete route ${route.routeKey}`),
      onSettled: () => setDeletingRoute(null),
    });
  }

  if (routes.error) {
    return (
      <ResourceErrorAlert
        error={routes.error}
        resourceLabel="routes"
        onRetry={() => void routes.refetch()}
      />
    );
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={buildColumns(integrationsById, authorizers.data ?? [])}
        variant="container"
        selectionType="single"
        trackBy="id"
        loading={routes.isPending}
        loadingText="Loading routes"
        ariaLabels={{
          selectionGroupLabel: 'Route selection',
          itemSelectionLabel: (_selection, route) => `Select ${route.routeKey}`,
          tableLabel: 'Routes',
        }}
        header={
          <Header
            counter={formatSelectionCounter(routes.data?.length ?? 0, selectedRoute !== undefined)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh routes"
                  loading={routes.isFetching && !routes.isPending}
                  onClick={() => void routes.refetch()}
                />
                <Button
                  disabled={!selectedRoute}
                  onClick={() => setDeletingRoute(selectedRoute ?? null)}
                >
                  Delete
                </Button>
                <Button
                  disabled={!selectedRoute?.integrationId}
                  loading={updateRoute.isPending}
                  onClick={() => selectedRoute && detachIntegration(selectedRoute)}
                >
                  Detach integration
                </Button>
                <Button
                  disabled={!selectedRoute}
                  onClick={() =>
                    selectedRoute &&
                    navigate(apigatewayPaths.httpEditRoute(apiId, selectedRoute.id))
                  }
                >
                  Edit
                </Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(apigatewayPaths.httpCreateRoute(apiId))}
                >
                  Create
                </Button>
              </SpaceBetween>
            }
          >
            Routes
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find routes"
            filteringAriaLabel="Find routes"
            countText={matchCountText(filteredItemsCount)}
          />
        }
      />
      {deletingRoute && (
        <ConfirmDeleteModal
          title="Delete route"
          loading={deleteRoute.isPending}
          onConfirm={() => confirmDelete(deletingRoute)}
          onDismiss={() => setDeletingRoute(null)}
        >
          Are you sure you want to delete the route <b>{deletingRoute.routeKey}</b>? Its integration
          is kept.
        </ConfirmDeleteModal>
      )}
    </>
  );
}

/** Built without a capture: the console shows routes as a tree with a details panel. */
export function HttpRoutesPage() {
  const apiId = useParams().apiId ?? '';
  return (
    <HttpApiLayout apiId={apiId} title="Routes">
      {() => <RoutesTable apiId={apiId} />}
    </HttpApiLayout>
  );
}
