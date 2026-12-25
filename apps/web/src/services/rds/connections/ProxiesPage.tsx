import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { rdsPaths } from '../rds-paths';
import { formatEngineFamily } from './connections-format';
import { useProxies } from './connections-queries';
import type { Proxy } from './connections-types';
import { DeleteProxyModal } from './proxies/DeleteProxyModal';
import { matchesCountText, PAGINATION_LABELS } from './table-parts';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<Proxy>[] = [
  {
    id: 'name',
    header: 'Proxy identifier',
    cell: (proxy) => <RouterLink href={rdsPaths.proxy(proxy.name)}>{proxy.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (proxy) => <RdsStatusIndicator status={proxy.status} />,
    sortingField: 'status',
  },
  {
    id: 'engineFamily',
    header: 'Engine family',
    cell: (proxy) => formatEngineFamily(proxy.engineFamily),
    sortingField: 'engineFamily',
  },
];

function matchesProxy(proxy: Proxy, filteringText: string): boolean {
  const search = filteringText.trim().toLowerCase();
  return [proxy.name, proxy.status, formatEngineFamily(proxy.engineFamily)].some((field) =>
    field.toLowerCase().includes(search),
  );
}

/** Proxies (captured). */
export function ProxiesPage() {
  const { data: proxies, error, isPending, isFetching, refetch } = useProxies();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<string | null>(null);
  const createButton = <Button onClick={() => navigate(rdsPaths.createProxy)}>Create proxy</Button>;
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(proxies ?? [], {
      filtering: {
        filteringFunction: matchesProxy,
        empty: (
          <EmptyState
            title="No proxies"
            description="You don't have any proxies."
            action={createButton}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No proxies match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name', keepSelection: true },
    });
  // The selection keeps the row it had when it was clicked; act on the proxy as it is now
  const selected = proxies?.find(({ name }) => name === collectionProps.selectedItems?.[0]?.name);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="proxies" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="name"
        loading={isPending}
        loadingText="Loading proxies"
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, proxy) => `Select ${proxy.name}`,
          tableLabel: 'Proxies',
        }}
        header={
          <Header
            counter={`(${proxies?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <ButtonDropdown
                  disabled={!selected}
                  items={[
                    { id: 'modify', text: 'Modify' },
                    { id: 'delete', text: 'Delete' },
                  ]}
                  onItemClick={({ detail }) => {
                    if (!selected) return;
                    if (detail.id === 'modify') navigate(rdsPaths.editProxy(selected.name));
                    if (detail.id === 'delete') setDeleting(selected.name);
                  }}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(rdsPaths.createProxy)}>
                  Create proxy
                </Button>
              </SpaceBetween>
            }
          >
            Proxies
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter by proxies"
            filteringAriaLabel="Filter by proxies"
            countText={matchesCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="proxies"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deleting && (
        <DeleteProxyModal
          name={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </SpaceBetween>
  );
}
