import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Grid, { type GridProps } from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { ecsPaths } from '../ecs-paths';
import {
  CreateRevisionDropdown,
  CreateTaskDefinitionDropdown,
  DeployDropdown,
} from './action-dropdowns';
import { LastUpdated } from '../LastUpdated';
import { useTaskDefinitionFamilies } from './task-definitions-queries';
import type { FamilyStatusFilter, TaskDefinitionFamily } from './task-definitions-types';

const STATUS_OPTIONS: { value: FamilyStatusFilter; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ALL', label: 'All' },
];

// The captured filter is about twice as wide as the status select
const FILTER_GRID: GridProps.ElementDefinition[] = [
  { colspan: { default: 12, xs: 7 } },
  { colspan: { default: 12, xs: 3 } },
];

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TaskDefinitionFamily>[] = [
  {
    id: 'family',
    header: 'Task definition',
    cell: (item) => (
      <RouterLink href={ecsPaths.taskDefinitionFamily(item.family)}>{item.family}</RouterLink>
    ),
    sortingField: 'family',
    isRowHeader: true,
    // Captured width; the status column takes the rest
    width: 790,
  },
  { id: 'status', header: 'Status of last revision', cell: (item) => item.status },
];

function matchesFamily(item: TaskDefinitionFamily, filteringText: string): boolean {
  return item.family.toLowerCase().includes(filteringText.trim().toLowerCase());
}

/** The revision Deploy and Create new revision start from: the newest active one. */
function revisionToUse(item: TaskDefinitionFamily | undefined) {
  if (!item) return null;
  return { family: item.family, revision: item.latestActiveRevision ?? item.latestRevision };
}

export function TaskDefinitionsPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<FamilyStatusFilter>('ACTIVE');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const families = useTaskDefinitionFamilies(status);

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(families.data ?? [], {
      filtering: {
        filteringFunction: matchesFamily,
        empty: (
          <EmptyState
            title="No task definitions"
            description="No task definitions to display."
            action={
              <Button onClick={() => navigate(ecsPaths.createTaskDefinition)}>
                Create new task definition
              </Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No task definitions match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'family' } } },
      selection: { trackBy: 'family', keepSelection: true },
    });

  const selected = collectionProps.selectedItems?.[0];
  const activeRevision =
    selected && selected.latestActiveRevision !== null
      ? { family: selected.family, revision: selected.latestActiveRevision }
      : null;

  return (
    <SpaceBetween size="m">
      {families.error && (
        <ResourceErrorAlert
          error={families.error}
          resourceLabel="task definitions"
          onRetry={() => void families.refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType="single"
        trackBy="family"
        loading={families.isPending}
        loadingText="Loading task definitions"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Task definition selection',
          itemSelectionLabel: (_selection, item) => `Select ${item.family}`,
          tableLabel: 'Task definitions',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={formatSelectionCounter(families.data?.length ?? 0, selected !== undefined)}
            info={<InfoLink topic="Task definitions" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <LastUpdated updatedAt={families.dataUpdatedAt} />
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh task definitions"
                  loading={families.isFetching && !families.isPending}
                  onClick={() => void families.refetch()}
                />
                <DeployDropdown
                  revision={activeRevision}
                  disabledReason={
                    selected ? 'The task definition has no active revision.' : undefined
                  }
                />
                <CreateRevisionDropdown revision={revisionToUse(selected)} />
                <CreateTaskDefinitionDropdown />
              </SpaceBetween>
            }
          >
            Task definitions
          </Header>
        }
        filter={
          <Grid gridDefinition={FILTER_GRID}>
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Filter task definitions"
              filteringAriaLabel="Filter task definitions"
              countText={matchCountText(filteredItemsCount)}
            />
            <Select
              inlineLabelText="Filter status"
              selectedOption={STATUS_OPTIONS.find((option) => option.value === status) ?? null}
              options={STATUS_OPTIONS}
              onChange={({ detail }) => {
                setStatus(detail.selectedOption.value as FamilyStatusFilter);
                actions.setSelectedItems([]);
              }}
            />
          </Grid>
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="task definitions"
            onPageSizeChange={setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}
