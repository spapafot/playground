import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatApiStatus, formatEndpointType, formatProtocol } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import { useApis } from '../apigateway-queries';
import type { ApiSummary } from '../apigateway-types';
import { DeleteApisModal } from './DeleteApisModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'APIs';
const AVAILABLE_STATUS = 'AVAILABLE';

function apiHref(api: ApiSummary): string {
  if (api.protocol === 'HTTP') return apigatewayPaths.httpApi(api.id);
  if (api.protocol === 'REST') return apigatewayPaths.restResources(api.id);
  return apigatewayPaths.webSocketRoutes(api.id);
}

function ApiNameCell({ api }: { api: ApiSummary }) {
  return <RouterLink href={apiHref(api)}>{api.name}</RouterLink>;
}

function ApiStatusCell({ apiStatus }: { apiStatus: string | null }) {
  if (!apiStatus) return <>{EMPTY_VALUE}</>;
  return (
    <StatusIndicator type={apiStatus === AVAILABLE_STATUS ? 'success' : 'info'}>
      {formatApiStatus(apiStatus)}
    </StatusIndicator>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ApiSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (api) => <ApiNameCell api={api} />,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (api) => api.description ?? EMPTY_VALUE,
    sortingField: 'description',
  },
  { id: 'id', header: 'ID', cell: (api) => api.id, sortingField: 'id' },
  {
    id: 'protocol',
    header: 'Protocol',
    cell: (api) => formatProtocol(api.protocol),
    sortingField: 'protocol',
  },
  {
    id: 'endpointType',
    header: 'Endpoint type',
    cell: (api) => formatEndpointType(api.endpointType),
    sortingField: 'endpointType',
  },
  {
    id: 'createdDate',
    header: 'Created',
    cell: (api) => formatDateTime(api.createdDate),
    sortingField: 'createdDate',
  },
  {
    id: 'securityPolicy',
    header: 'Security policy',
    cell: (api) => api.securityPolicy ?? EMPTY_VALUE,
    sortingField: 'securityPolicy',
  },
  {
    id: 'apiStatus',
    header: 'API status',
    cell: (api) => <ApiStatusCell apiStatus={api.apiStatus} />,
    sortingField: 'apiStatus',
  },
];

function matchesApi(api: ApiSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [api.name, api.id, api.description ?? '', formatProtocol(api.protocol)].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

export function ApiListPage() {
  const { data: apis, error, isPending, isFetching, refetch } = useApis();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingApis, setDeletingApis] = useState<readonly ApiSummary[]>([]);
  const createApiButton = (
    <Button onClick={() => navigate(apigatewayPaths.createApi)}>Create API</Button>
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(apis ?? [], {
      filtering: {
        filteringFunction: matchesApi,
        empty: (
          <EmptyState
            title="No API"
            description="You don’t have any APIs."
            action={createApiButton}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No APIs match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'id' },
    });

  const selectedApis = collectionProps.selectedItems ?? [];

  return (
    <SpaceBetween size="m">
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
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy="id"
        loading={isPending}
        loadingText="Loading APIs"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          allItemsSelectionLabel: () => 'Select all APIs',
          itemSelectionLabel: (_selection, api) => `Select ${api.name}`,
          tableLabel: 'APIs',
        }}
        header={
          <Header
            counter={`(${selectedApis.length}/${apis?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh APIs"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selectedApis.length === 0}
                  onClick={() => setDeletingApis(selectedApis)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(apigatewayPaths.createApi)}>
                  Create API
                </Button>
              </SpaceBetween>
            }
          >
            APIs
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find APIs"
            filteringAriaLabel="Find APIs"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingApis.length > 0 && (
        <DeleteApisModal
          apis={deletingApis}
          onDismiss={() => setDeletingApis([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
