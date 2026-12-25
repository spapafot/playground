import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatList } from '../app-clients/app-client-options';
import { applicationsPaths } from '../applications-paths';
import { useDeleteResourceServer, useResourceServers } from '../applications-queries';
import type { ResourceServer } from '../applications-types';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { findSelectedRow } from '../../selected-row';
import { matchCountText } from '../../../../utils/match-count';

const DESCRIPTION =
  'Configure resource servers. A resource server is a remote server that authorizes access ' +
  'based on OAuth 2.0 scopes in an access token.';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ResourceServer>[] = [
  {
    id: 'name',
    header: 'Resource server name',
    cell: (server) => server.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'identifier',
    header: 'Resource server identifier',
    cell: (server) => server.identifier,
    sortingField: 'identifier',
  },
  {
    id: 'scopes',
    header: 'Custom scopes',
    cell: (server) => formatList(server.scopes.map((scope) => scope.scopeName)),
  },
];

function matchesServer(server: ResourceServer, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return server.name.toLowerCase().includes(text) || server.identifier.toLowerCase().includes(text);
}

function DeleteResourceServerModal({
  poolId,
  server,
  onDismiss,
  onDeleted,
}: {
  poolId: string;
  server: ResourceServer;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteServer = useDeleteResourceServer(poolId);

  function confirmDelete(): void {
    deleteServer.mutate(server.identifier, {
      onSuccess: () => {
        notify({ type: 'success', content: `Resource server ${server.name} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete resource server ${server.name}`),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title={`Delete resource server ${server.name}?`}
      loading={deleteServer.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Delete <b>{server.name}</b> ({server.identifier})? App clients can no longer request its
      custom scopes. This action cannot be undone.
    </DeleteConfirmationModal>
  );
}

export function ResourceServerListPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { data: servers, error, isPending, refetch } = useResourceServers(poolId);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingServer, setDeletingServer] = useState<ResourceServer | null>(null);
  const createPath = applicationsPaths.createResourceServer(poolId);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(servers ?? [], {
      filtering: {
        filteringFunction: matchesServer,
        empty: (
          <EmptyState
            title="No resource servers"
            description="No resource servers to display."
            action={<Button onClick={() => navigate(createPath)}>Create resource server</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'identifier' },
    });

  if (isNotFound(error)) return <PoolNotFoundState poolId={poolId} />;

  const selectedServer = findSelectedRow(servers, collectionProps.selectedItems, 'identifier');

  return (
    <ContentLayout header={<Header variant="h1">Resource servers</Header>}>
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="resource servers"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={COLUMN_DEFINITIONS}
          variant="container"
          selectionType="single"
          trackBy="identifier"
          loading={isPending}
          loadingText="Loading resource servers"
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, server) => `Select ${server.name}`,
            tableLabel: 'Resource servers',
          }}
          header={
            <Header
              variant="h2"
              counter={`(${servers?.length ?? 0})`}
              info={<InfoLink topic="Resource servers" />}
              description={DESCRIPTION}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    ariaLabel="Edit resource servers"
                    disabled={!selectedServer}
                    href={
                      selectedServer
                        ? applicationsPaths.editResourceServer(poolId, selectedServer.identifier)
                        : undefined
                    }
                    onFollow={(event) => {
                      event.preventDefault();
                      if (selectedServer) {
                        navigate(
                          applicationsPaths.editResourceServer(poolId, selectedServer.identifier),
                        );
                      }
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    disabled={!selectedServer}
                    onClick={() => setDeletingServer(selectedServer ?? null)}
                  >
                    Delete
                  </Button>
                  <Button variant="primary" onClick={() => navigate(createPath)}>
                    Create resource server
                  </Button>
                </SpaceBetween>
              }
            >
              Resource servers
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search resource servers by name or ID"
              filteringAriaLabel="Search resource servers by name or ID"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
        />
      </SpaceBetween>
      {deletingServer && (
        <DeleteResourceServerModal
          poolId={poolId}
          server={deletingServer}
          onDismiss={() => setDeletingServer(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
