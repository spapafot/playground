import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { RdsStatusIndicator } from '../../components/RdsStatusIndicator';
import { rdsPaths } from '../../rds-paths';
import { arnAccount, formatDestinationType } from '../connections-format';
import { isChangingStatus, useIntegrations } from '../connections-queries';
import type { Integration } from '../connections-types';
import { matchesCountText, PAGINATION_LABELS } from '../table-parts';
import { DeleteIntegrationModal } from './DeleteIntegrationModal';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<Integration>[] = [
  {
    id: 'name',
    header: 'Integration name',
    cell: (integration) => (
      <RouterLink href={rdsPaths.integration(integration.name)}>{integration.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (integration) => <RdsStatusIndicator status={integration.status} />,
    sortingField: 'status',
  },
  {
    id: 'created',
    header: 'Creation date',
    cell: (integration) => formatDateTime(integration.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'source',
    header: 'Source ARN',
    cell: (integration) => integration.sourceArn ?? EMPTY_VALUE,
  },
  {
    id: 'account',
    header: 'Destination AWS account',
    cell: (integration) => arnAccount(integration.targetArn),
  },
  {
    id: 'type',
    header: 'Destination type',
    cell: (integration) => formatDestinationType(integration.targetArn),
  },
  {
    id: 'target',
    header: 'Destination ARN',
    cell: (integration) => integration.targetArn ?? EMPTY_VALUE,
  },
];

function matchesIntegration(integration: Integration, filteringText: string): boolean {
  const search = filteringText.trim().toLowerCase();
  return [
    integration.name,
    integration.status,
    integration.sourceArn ?? '',
    integration.targetArn ?? '',
  ].some((field) => field.toLowerCase().includes(search));
}

interface IntegrationsTableProps {
  /** Only the integrations with this source database; without it those of the account. */
  sourceArn?: string;
}

/** The integrations with their actions, on the Zero-ETL page and on a database's tab. */
export function IntegrationsTable({ sourceArn }: IntegrationsTableProps) {
  const { data: integrations, error, isPending, refetch } = useIntegrations();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<string | null>(null);
  const shown = useMemo(
    () =>
      sourceArn
        ? integrations?.filter((integration) => integration.sourceArn === sourceArn)
        : integrations,
    [integrations, sourceArn],
  );
  const create = () =>
    navigate(sourceArn ? rdsPaths.createIntegrationFrom(sourceArn) : rdsPaths.createIntegration);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(shown ?? [], {
      filtering: {
        filteringFunction: matchesIntegration,
        empty: (
          <EmptyState
            title="No integrations"
            description=""
            action={<Button onClick={create}>Create zero-ETL integration</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No integrations match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name', keepSelection: true },
    });
  // The selection keeps the row it had when it was clicked; act on the integration as it is now
  const selected = shown?.find(({ name }) => name === collectionProps.selectedItems?.[0]?.name);
  // ModifyIntegration and DeleteIntegration need an active integration
  const isSelectedBusy = selected ? isChangingStatus(selected.status) : true;

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="integrations"
          onRetry={() => void refetch()}
        />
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
        loadingText="Loading integrations"
        ariaLabels={{
          selectionGroupLabel: 'Integration selection',
          itemSelectionLabel: (_selection, integration) => `Select ${integration.name}`,
          tableLabel: 'Zero-ETL integrations',
        }}
        header={
          <Header
            counter={`(${shown?.length ?? 0})`}
            description={
              sourceArn
                ? 'The zero-ETL integrations with this database as the source.'
                : 'View the integrations in your account.'
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={isSelectedBusy}
                  onClick={() => selected && navigate(rdsPaths.editIntegration(selected.name))}
                >
                  Modify
                </Button>
                <Button
                  disabled={isSelectedBusy}
                  onClick={() => selected && setDeleting(selected.name)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={create}>
                  Create zero-ETL integration
                </Button>
              </SpaceBetween>
            }
          >
            Zero-ETL integrations
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter integrations"
            filteringAriaLabel="Filter integrations"
            countText={matchesCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="integrations"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deleting && (
        <DeleteIntegrationModal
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
