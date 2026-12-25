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
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { rdsPaths } from '../../rds-paths';
import { DeleteGroupsModal } from '../components/DeleteGroupsModal';
import {
  formatCounter,
  matchesCountText,
  NoMatch,
  PAGINATION_LABELS,
} from '../components/table-parts';
import { formatValue } from '../groups-format';
import { useDeleteSubnetGroup, useSubnetGroups } from '../groups-queries';
import type { SubnetGroup } from '../groups-types';

const RESOURCE_LABEL = 'subnet groups';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<SubnetGroup>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (group) => <RouterLink href={rdsPaths.subnetGroup(group.name)}>{group.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (group) => formatValue(group.description),
    sortingField: 'description',
  },
  { id: 'status', header: 'Status', cell: (group) => formatValue(group.status) },
  { id: 'vpc', header: 'VPC', cell: (group) => formatValue(group.vpcId), sortingField: 'vpcId' },
];

function matchesGroup(group: SubnetGroup, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [group.name, group.description, group.vpcId ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

export function SubnetGroupsPage() {
  const { data: groups, error, isPending, isFetching, refetch } = useSubnetGroups();
  const deleteSubnetGroup = useDeleteSubnetGroup();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const createButton = (
    <Button onClick={() => navigate(rdsPaths.createSubnetGroup)}>Create DB subnet group</Button>
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(groups ?? [], {
      filtering: {
        filteringFunction: matchesGroup,
        empty: (
          <EmptyState
            title="No db subnet groups"
            description="You don't have any db subnet groups."
            action={createButton}
          />
        ),
        noMatch: (
          <NoMatch resourceLabel={RESOURCE_LABEL} onClear={() => actions.setFiltering('')} />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name', keepSelection: true },
    });
  const selectedNames = new Set(collectionProps.selectedItems?.map((group) => group.name));
  const selected = (groups ?? []).filter((group) => selectedNames.has(group.name));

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
        trackBy="name"
        loading={isPending}
        loadingText="Loading subnet groups"
        ariaLabels={{
          selectionGroupLabel: 'Subnet group selection',
          allItemsSelectionLabel: () => 'Select all subnet groups',
          itemSelectionLabel: (_selection, group) => `Select ${group.name}`,
          tableLabel: 'Subnet groups',
        }}
        header={
          <Header
            counter={formatCounter(groups?.length ?? 0, selected.length)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selected.length !== 1}
                  onClick={() =>
                    selected[0] && navigate(rdsPaths.editSubnetGroup(selected[0].name))
                  }
                >
                  Edit
                </Button>
                <Button disabled={selected.length === 0} onClick={() => setIsDeleteOpen(true)}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(rdsPaths.createSubnetGroup)}>
                  Create DB subnet group
                </Button>
              </SpaceBetween>
            }
          >
            Subnet groups
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter by subnet group"
            filteringAriaLabel="Filter by subnet group"
            countText={matchesCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {isDeleteOpen && (
        <DeleteGroupsModal
          resourceLabel="DB subnet group"
          groups={selected}
          nameOf={(group) => group.name}
          deleteGroup={(group) => deleteSubnetGroup.mutateAsync(group.name)}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={(deleted) =>
            actions.setSelectedItems(
              selected.filter((group) => !deleted.some((gone) => gone.name === group.name)),
            )
          }
        />
      )}
    </SpaceBetween>
  );
}
