import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { apigatewayPaths } from '../apigateway-paths';
import { useDeleteMethod, useDeleteResource, useRestResources } from '../apigateway-queries';
import type { RestMethodSummary, RestResource } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { ResourceTree } from './ResourceTree';
import {
  buildResourceTree,
  findRootResource,
  formatApiKeyRequired,
  formatAuthorization,
  formatRestIntegrationType,
} from './rest-api-model';
import { RestApiLayout } from './RestApiLayout';

const ROOT_PATH = '/';
const TREE_COLUMNS = { colspan: { default: 12, m: 4 } };
const DETAIL_COLUMNS = { colspan: { default: 12, m: 8 } };
const RESOURCE_DETAIL_COLUMNS = 2;

function buildMethodColumns(
  apiId: string,
  resourceId: string,
): TableProps.ColumnDefinition<RestMethodSummary>[] {
  return [
    {
      id: 'httpMethod',
      header: 'Method type',
      cell: (method) => (
        <RouterLink href={apigatewayPaths.restMethod(apiId, resourceId, method.httpMethod)}>
          {method.httpMethod}
        </RouterLink>
      ),
      isRowHeader: true,
    },
    {
      id: 'integration',
      header: 'Integration type',
      cell: (method) => formatRestIntegrationType(method.integration),
    },
    {
      id: 'authorization',
      header: 'Authorization',
      cell: (method) => formatAuthorization(method.authorizationType),
    },
    {
      id: 'apiKey',
      header: 'API key',
      cell: (method) => formatApiKeyRequired(method.apiKeyRequired),
    },
  ];
}

interface ResourceDetailsProps {
  apiId: string;
  resource: RestResource;
  onDeleted: () => void;
}

function ResourceDetails({ apiId, resource, onDeleted }: ResourceDetailsProps) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-api-resource-details');
  const deleteResource = useDeleteResource(apiId);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const isRoot = resource.path === ROOT_PATH;

  function confirmDelete(): void {
    deleteResource.mutate(resource.id, {
      onSuccess: () => {
        flash.reportSuccess(`Resource ${resource.path} deleted successfully.`);
        onDeleted();
      },
      onError: (error) => flash.reportFailure(error, `Failed to delete resource ${resource.path}`),
      onSettled: () => setIsDeleteOpen(false),
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={isRoot} onClick={() => setIsDeleteOpen(true)}>
                Delete
              </Button>
              <Button onClick={() => navigate(apigatewayPaths.restEnableCors(apiId, resource.id))}>
                Enable CORS
              </Button>
            </SpaceBetween>
          }
        >
          Resource details
        </Header>
      }
    >
      <KeyValuePairs
        columns={RESOURCE_DETAIL_COLUMNS}
        items={[
          { label: 'Path', value: resource.path },
          {
            label: 'Resource ID',
            value: <CopyableValue label="Resource ID" value={resource.id} />,
          },
        ]}
      />
      {isDeleteOpen && (
        <ConfirmDeleteModal
          title="Delete resource?"
          loading={deleteResource.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setIsDeleteOpen(false)}
        >
          Are you sure you want to delete the resource <b>{resource.path}</b>? Its methods and child
          resources are deleted with it. You can&apos;t undo this action.
        </ConfirmDeleteModal>
      )}
    </Container>
  );
}

function MethodsTable({ apiId, resource }: { apiId: string; resource: RestResource }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-api-methods-table');
  const deleteMethod = useDeleteMethod(apiId, resource.id);
  const [selectedMethods, setSelectedMethods] = useState<RestMethodSummary[]>([]);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingMethod, setDeletingMethod] = useState<RestMethodSummary | null>(null);
  const selectedMethod = selectedMethods[0];
  const createMethodPath = apigatewayPaths.restCreateMethod(apiId, resource.id);

  function confirmDelete(): void {
    if (!deletingMethod) return;
    const { httpMethod } = deletingMethod;
    deleteMethod.mutate(httpMethod, {
      onSuccess: () => {
        flash.reportSuccess(`Method ${httpMethod} on ${resource.path} deleted successfully.`);
        setSelectedMethods([]);
      },
      onError: (error) => flash.reportFailure(error, `Failed to delete method ${httpMethod}`),
      onSettled: () => setDeletingMethod(null),
    });
  }

  return (
    <>
      <Table
        items={resource.methods}
        columnDefinitions={buildMethodColumns(apiId, resource.id)}
        trackBy="httpMethod"
        selectionType="single"
        selectedItems={selectedMethods}
        onSelectionChange={({ detail }) => setSelectedMethods(detail.selectedItems)}
        ariaLabels={{
          selectionGroupLabel: 'Method selection',
          itemSelectionLabel: (_selection, method) => `Select ${method.httpMethod}`,
          tableLabel: 'Methods',
        }}
        empty={
          <EmptyState
            title="No methods"
            description="Create a method to handle requests to this resource."
            action={<Button onClick={() => navigate(createMethodPath)}>Create method</Button>}
          />
        }
        header={
          <Header
            counter={`(${resource.methods.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selectedMethod}
                  onClick={() => setDeletingMethod(selectedMethod ?? null)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(createMethodPath)}>
                  Create method
                </Button>
              </SpaceBetween>
            }
          >
            Methods
          </Header>
        }
      />
      {deletingMethod && (
        <ConfirmDeleteModal
          title="Delete method?"
          loading={deleteMethod.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setDeletingMethod(null)}
        >
          Are you sure you want to delete the <b>{deletingMethod.httpMethod}</b> method of{' '}
          <b>{resource.path}</b>? You can&apos;t undo this action.
        </ConfirmDeleteModal>
      )}
    </>
  );
}

function ResourcesContent({ apiId, resourceId }: { apiId: string; resourceId?: string }) {
  const navigate = useNavigate();
  const { data: resources, error, isPending, refetch } = useRestResources(apiId);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="resources" onRetry={() => void refetch()} />
    );
  }
  if (isPending) {
    return <LoadingState text="Loading resources" />;
  }

  const root = findRootResource(resources);
  const selected = resourceId ? resources.find((resource) => resource.id === resourceId) : root;
  const parentId = selected?.parentId ?? root?.id;

  return (
    <Grid gridDefinition={[TREE_COLUMNS, DETAIL_COLUMNS]}>
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button
                disabled={!selected}
                onClick={() =>
                  selected && navigate(apigatewayPaths.restCreateResource(apiId, selected.id))
                }
              >
                Create resource
              </Button>
            }
          >
            Resources
          </Header>
        }
      >
        <ResourceTree
          apiId={apiId}
          nodes={buildResourceTree(resources)}
          selectedResourceId={selected?.id}
        />
      </Container>
      {selected ? (
        <SpaceBetween size="l">
          <ResourceDetails
            key={selected.id}
            apiId={apiId}
            resource={selected}
            onDeleted={() =>
              navigate(
                parentId
                  ? apigatewayPaths.restResource(apiId, parentId)
                  : apigatewayPaths.restResources(apiId),
              )
            }
          />
          <MethodsTable key={`methods-${selected.id}`} apiId={apiId} resource={selected} />
        </SpaceBetween>
      ) : (
        <Box>
          <NotFoundState
            title="Resource not found"
            message={`The resource ${resourceId ?? ''} does not exist in this API.`}
            backHref={apigatewayPaths.restResources(apiId)}
            backText="Back to resources"
          />
        </Box>
      )}
    </Grid>
  );
}

/** Built without a capture: resources tree on the left, the selected resource on the right. */
export function RestResourcesPage() {
  const { apiId = '', resourceId } = useParams();

  return (
    <RestApiLayout apiId={apiId}>
      {() => <ResourcesContent apiId={apiId} resourceId={resourceId} />}
    </RestApiLayout>
  );
}
