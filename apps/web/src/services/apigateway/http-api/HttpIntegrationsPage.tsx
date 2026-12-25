import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatSelectionCounter } from '../../../utils/table-text';
import { formatIntegrationTarget, formatIntegrationType } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import { useDeleteIntegration, useHttpIntegrations, useHttpRoutes } from '../apigateway-queries';
import type { HttpIntegration } from '../apigateway-types';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { useFormFlash } from '../../../shell/use-form-flash';
import { HttpApiLayout } from './HttpApiLayout';

function TargetCell({ integration }: { integration: HttpIntegration }) {
  if (integration.kind === 'lambda' && integration.functionName) {
    return (
      <RouterLink href={apigatewayPaths.lambdaFunction(integration.functionName)}>
        {integration.functionName}
      </RouterLink>
    );
  }
  return <>{integration.uri ?? EMPTY_VALUE}</>;
}

function buildColumns(
  routeKeysByIntegration: Map<string, string[]>,
): TableProps.ColumnDefinition<HttpIntegration>[] {
  return [
    {
      id: 'target',
      header: 'Target',
      cell: (integration) => <TargetCell integration={integration} />,
      isRowHeader: true,
    },
    {
      id: 'type',
      header: 'Integration type',
      cell: (integration) => formatIntegrationType(integration),
    },
    { id: 'id', header: 'Integration ID', cell: (integration) => integration.id },
    {
      id: 'routes',
      header: 'Attached routes',
      cell: (integration) => routeKeysByIntegration.get(integration.id)?.join(', ') || EMPTY_VALUE,
    },
    {
      id: 'method',
      header: 'Method',
      cell: (integration) =>
        (integration.kind === 'http' ? integration.method : null) ?? EMPTY_VALUE,
    },
    {
      id: 'payloadFormatVersion',
      header: 'Payload format version',
      cell: (integration) => integration.payloadFormatVersion ?? EMPTY_VALUE,
    },
  ];
}

function IntegrationsTable({ apiId }: { apiId: string }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-http-api-integrations-table');
  const integrations = useHttpIntegrations(apiId);
  const routes = useHttpRoutes(apiId);
  const deleteIntegration = useDeleteIntegration(apiId);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingIntegration, setDeletingIntegration] = useState<HttpIntegration | null>(null);
  const routeKeysByIntegration = new Map<string, string[]>();
  for (const route of routes.data ?? []) {
    if (!route.integrationId) continue;
    const keys = routeKeysByIntegration.get(route.integrationId) ?? [];
    routeKeysByIntegration.set(route.integrationId, [...keys, route.routeKey]);
  }

  const { items, actions, collectionProps } = useCollection(integrations.data ?? [], {
    filtering: {
      empty: (
        <EmptyState
          title="No integrations"
          description="Create an integration to connect a route to a backend."
          action={
            <Button onClick={() => navigate(apigatewayPaths.httpCreateIntegration(apiId))}>
              Create
            </Button>
          }
        />
      ),
    },
    selection: { trackBy: 'id' },
  });
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  const selectedIntegration = integrations.data?.find((item) => item.id === selectedId);
  const attachedRouteKeys = deletingIntegration
    ? (routeKeysByIntegration.get(deletingIntegration.id) ?? [])
    : [];

  function confirmDelete(integration: HttpIntegration): void {
    const label = formatIntegrationTarget(integration);
    deleteIntegration.mutate(integration.id, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully deleted integration ${label}.`);
        actions.setSelectedItems([]);
      },
      onError: (error) => flash.reportFailure(error, `Failed to delete integration ${label}`),
      onSettled: () => setDeletingIntegration(null),
    });
  }

  if (integrations.error) {
    return (
      <ResourceErrorAlert
        error={integrations.error}
        resourceLabel="integrations"
        onRetry={() => void integrations.refetch()}
      />
    );
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={buildColumns(routeKeysByIntegration)}
        variant="container"
        selectionType="single"
        trackBy="id"
        loading={integrations.isPending}
        loadingText="Loading integrations"
        ariaLabels={{
          selectionGroupLabel: 'Integration selection',
          itemSelectionLabel: (_selection, integration) =>
            `Select ${formatIntegrationTarget(integration)}`,
          tableLabel: 'Integrations',
        }}
        header={
          <Header
            counter={formatSelectionCounter(
              integrations.data?.length ?? 0,
              selectedIntegration !== undefined,
            )}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh integrations"
                  loading={integrations.isFetching && !integrations.isPending}
                  onClick={() => {
                    void integrations.refetch();
                    void routes.refetch();
                  }}
                />
                <Button
                  disabled={!selectedIntegration}
                  onClick={() => setDeletingIntegration(selectedIntegration ?? null)}
                >
                  Delete
                </Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(apigatewayPaths.httpCreateIntegration(apiId))}
                >
                  Create
                </Button>
              </SpaceBetween>
            }
          >
            Integrations
          </Header>
        }
      />
      {deletingIntegration && (
        <ConfirmDeleteModal
          title="Delete integration"
          loading={deleteIntegration.isPending}
          onConfirm={() => confirmDelete(deletingIntegration)}
          onDismiss={() => setDeletingIntegration(null)}
        >
          {attachedRouteKeys.length > 0 ? (
            <>
              The integration <b>{formatIntegrationTarget(deletingIntegration)}</b> is attached to{' '}
              {attachedRouteKeys.join(', ')}. Detach it from these routes first: API Gateway refuses
              to delete an integration that routes still use.
            </>
          ) : (
            <>
              Are you sure you want to delete the integration{' '}
              <b>{formatIntegrationTarget(deletingIntegration)}</b>?
            </>
          )}
        </ConfirmDeleteModal>
      )}
    </>
  );
}

/** Built without a capture: the console splits this into attach and manage views. */
export function HttpIntegrationsPage() {
  const apiId = useParams().apiId ?? '';
  return (
    <HttpApiLayout apiId={apiId} title="Integrations">
      {() => <IntegrationsTable apiId={apiId} />}
    </HttpApiLayout>
  );
}
