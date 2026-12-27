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
import { DEFAULT_OPTION_GROUP_NOTICE, formatOptionNames, formatValue } from '../groups-format';
import { useDeleteOptionGroup, useOptionGroups } from '../groups-queries';
import type { OptionGroup } from '../groups-types';
import { DeleteOptionModal } from './DeleteOptionModal';

const RESOURCE_LABEL = 'option groups';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<OptionGroup>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (group) => <RouterLink href={rdsPaths.optionGroup(group.name)}>{group.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'description', header: 'Description', cell: (group) => formatValue(group.description) },
  { id: 'engine', header: 'Engine', cell: (group) => group.engine, sortingField: 'engine' },
  {
    id: 'engineVersion',
    header: 'Engine version',
    cell: (group) => group.majorEngineVersion,
    sortingField: 'majorEngineVersion',
  },
  { id: 'options', header: 'Options', cell: formatOptionNames },
];

function matchesGroup(group: OptionGroup, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [group.name, group.description, group.engine, group.majorEngineVersion].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

export function OptionGroupsPage() {
  const { data: groups, error, isPending, isFetching, refetch } = useOptionGroups();
  const deleteOptionGroup = useDeleteOptionGroup();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isDeletingGroups, setIsDeletingGroups] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingOptionsOf, setDeletingOptionsOf] = useState<OptionGroup | null>(null);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(groups ?? [], {
      filtering: {
        filteringFunction: matchesGroup,
        empty: (
          <EmptyState
            title="No option groups found"
            description=""
            action={
              <Button onClick={() => navigate(rdsPaths.createOptionGroup)}>Create group</Button>
            }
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
  // The selection keeps the rows it had when they were clicked; act on the groups as they are now
  const selectedNames = new Set(collectionProps.selectedItems?.map((group) => group.name));
  const selected = (groups ?? []).filter((group) => selectedNames.has(group.name));
  const [single] = selected.length === 1 ? selected : [];
  const [firstOption] = single?.options ?? [];
  // Default groups cannot be deleted, as in AWS
  const canDeleteGroups = selected.length > 0 && selected.every((group) => !group.isDefault);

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
        loadingText="Loading option groups"
        ariaLabels={{
          selectionGroupLabel: 'Option group selection',
          allItemsSelectionLabel: () => 'Select all option groups',
          itemSelectionLabel: (_selection, group) => `Select ${group.name}`,
          tableLabel: 'Option groups',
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
                  disabled={!single || single.isDefault}
                  disabledReason={single?.isDefault ? DEFAULT_OPTION_GROUP_NOTICE : undefined}
                  onClick={() => single && navigate(rdsPaths.addOption(single.name))}
                >
                  Add option
                </Button>
                <Button
                  disabled={!single || !firstOption}
                  onClick={() =>
                    single &&
                    firstOption &&
                    navigate(rdsPaths.modifyOption(single.name, firstOption.name))
                  }
                >
                  Modify option
                </Button>
                <Button
                  disabled={!firstOption}
                  onClick={() => setDeletingOptionsOf(single ?? null)}
                >
                  Delete option
                </Button>
                <Button disabled={!canDeleteGroups} onClick={() => setIsDeletingGroups(true)}>
                  Delete option group
                </Button>
                <Button variant="primary" onClick={() => navigate(rdsPaths.createOptionGroup)}>
                  Create group
                </Button>
              </SpaceBetween>
            }
          >
            Option groups
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter by option groups"
            filteringAriaLabel="Filter by option groups"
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
      {deletingOptionsOf && (
        <DeleteOptionModal
          group={deletingOptionsOf}
          initialOptionNames={[]}
          onDismiss={() => setDeletingOptionsOf(null)}
        />
      )}
      {isDeletingGroups && (
        <DeleteGroupsModal
          resourceLabel="option group"
          groups={selected}
          nameOf={(group) => group.name}
          deleteGroup={(group) => deleteOptionGroup.mutateAsync(group.name)}
          onDismiss={() => setIsDeletingGroups(false)}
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
