import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import { BoldEmptyState } from '../components/BoldEmptyState';
import { StatusCell } from '../components/StatusCell';
import { matchesAny, PAGINATION_LABELS } from '../components/table-labels';
import { isSettling } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useGateways } from '../tools-queries';
import type { GatewaySummary } from '../tools-types';
import { DeleteGatewayModal } from './DeleteGatewayModal';
import { matchCountText } from '../../../../utils/match-count';

/** The console's Invocations, Error rate and Throttle rate columns are metrics: left out. */
const COLUMNS: TableProps.ColumnDefinition<GatewaySummary>[] = [
  {
    id: 'name',
    header: 'Gateway name',
    cell: (gateway) => (
      <RouterLink href={toolsPaths.gateway(gateway.id)}>{gateway.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (gateway) => <StatusCell status={gateway.status} />,
    sortingField: 'status',
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (gateway) => formatDateTime(gateway.createdAt),
    sortingField: 'createdAt',
  },
];

export function GatewaysTable() {
  const { data: gateways, error, isPending, refetch } = useGateways();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingGateway, setDeletingGateway] = useState<GatewaySummary | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(gateways ?? [], {
      filtering: {
        filteringFunction: (gateway, text) =>
          matchesAny([gateway.name, gateway.id, gateway.description, gateway.status], text),
        empty: <BoldEmptyState title="No gateways found" />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No gateways match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      selection: { trackBy: 'id', keepSelection: true },
    });
  // The collection keeps the object selected before a refetch, so the row's status is looked up
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  const selected = gateways?.find(({ id }) => id === selectedId);
  // A gateway that is being created, updated or deleted cannot be changed
  const actionable = selected && !isSettling(selected.status) ? selected : null;

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="gateways" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMNS}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading gateways"
        ariaLabels={{
          selectionGroupLabel: 'Gateway selection',
          itemSelectionLabel: (_selection, gateway) => `Select ${gateway.name}`,
          tableLabel: 'Gateways',
        }}
        header={
          <Header
            counter={`(${gateways?.length ?? 0})`}
            info={<InfoLink topic="Gateways" />}
            description="Gateways associate targets to tools to connect to your agent runtime."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!actionable}
                  onClick={() => actionable && navigate(toolsPaths.editGateway(actionable.id))}
                >
                  Edit
                </Button>
                <Button disabled={!actionable} onClick={() => setDeletingGateway(actionable)}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(toolsPaths.createGateway)}>
                  Create Gateway
                </Button>
              </SpaceBetween>
            }
          >
            Gateways
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find gateways"
            filteringAriaLabel="Find gateways"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="gateways"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingGateway && (
        <DeleteGatewayModal
          gatewayId={deletingGateway.id}
          gatewayName={deletingGateway.name}
          onDismiss={() => setDeletingGateway(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
