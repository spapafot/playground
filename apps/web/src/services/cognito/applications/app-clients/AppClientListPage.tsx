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
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { applicationsPaths } from '../applications-paths';
import { useAppClients } from '../applications-queries';
import type { AppClientSummary } from '../applications-types';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { findSelectedRow } from '../../selected-row';
import { DeleteAppClientModal } from './DeleteAppClientModal';
import { matchCountText } from '../../../../utils/match-count';

const RESOURCE_LABEL = 'app clients';
const DESCRIPTION =
  'Configure an app client. App clients are the user pool authentication resources attached ' +
  'to your app. Select an app client to configure the permitted authentication actions for an app.';

function matchesClient(appClient: AppClientSummary, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return (
    appClient.clientName.toLowerCase().includes(text) ||
    appClient.clientId.toLowerCase().includes(text)
  );
}

export function AppClientListPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { data: appClients, error, isPending, isFetching, refetch } = useAppClients(poolId);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingClient, setDeletingClient] = useState<AppClientSummary | null>(null);
  const createAction = (
    <Button onClick={() => navigate(applicationsPaths.createAppClient(poolId))}>
      Create app client
    </Button>
  );

  const columnDefinitions: TableProps.ColumnDefinition<AppClientSummary>[] = [
    {
      id: 'clientName',
      header: 'App client name',
      cell: (appClient) => (
        <RouterLink href={applicationsPaths.appClient(poolId, appClient.clientId)}>
          {appClient.clientName}
        </RouterLink>
      ),
      sortingField: 'clientName',
      isRowHeader: true,
    },
    {
      id: 'clientId',
      header: 'Client ID',
      cell: (appClient) => appClient.clientId,
      sortingField: 'clientId',
    },
  ];

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(appClients ?? [], {
      filtering: {
        filteringFunction: matchesClient,
        empty: (
          <EmptyState
            title="No app clients"
            description="No app clients to display."
            action={createAction}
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
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'clientId' },
    });

  if (isNotFound(error)) return <PoolNotFoundState poolId={poolId} />;

  const selectedClient = findSelectedRow(appClients, collectionProps.selectedItems, 'clientId');

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="App clients and analytics" />}>
          App clients and analytics
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel={RESOURCE_LABEL}
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columnDefinitions}
          variant="container"
          selectionType="single"
          trackBy="clientId"
          loading={isPending}
          loadingText="Loading app clients"
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, appClient) => `Select ${appClient.clientName}`,
            tableLabel: 'App clients',
          }}
          header={
            <Header
              variant="h2"
              counter={`(${appClients?.length ?? 0})`}
              info={<InfoLink topic="App clients" />}
              description={DESCRIPTION}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh app clients"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button
                    disabled={!selectedClient}
                    onClick={() => setDeletingClient(selectedClient ?? null)}
                  >
                    Delete
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => navigate(applicationsPaths.createAppClient(poolId))}
                  >
                    Create app client
                  </Button>
                </SpaceBetween>
              }
            >
              App clients
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search app clients by name or ID"
              filteringAriaLabel="Search app clients by name or ID"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel={RESOURCE_LABEL}
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {deletingClient && (
        <DeleteAppClientModal
          poolId={poolId}
          appClient={deletingClient}
          onDismiss={() => setDeletingClient(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
