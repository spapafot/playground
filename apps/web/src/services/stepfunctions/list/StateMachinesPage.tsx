import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import Toggle from '@cloudscape-design/components/toggle';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { DeleteStateMachineModal } from '../DeleteStateMachineModal';
import { PAGINATION_LABELS } from '../pagination-labels';
import {
  EXECUTION_STATUSES,
  formatTime,
  stateMachineStatusLabel,
  stateMachineTypeLabel,
} from '../stepfunctions-format';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import { isDeleting, useExecutionCounts, useStateMachines } from '../stepfunctions-queries';
import type { ExecutionCounts, ExecutionStatus, StateMachineSummary } from '../stepfunctions-types';

const TITLE = 'State machines';
const SEARCH_LABEL = 'Search for state machines';
const ANY_TYPE: SelectProps.Option = { value: '', label: 'Any type' };
const TYPE_OPTIONS: SelectProps.Option[] = [
  ANY_TYPE,
  { value: 'STANDARD', label: 'Standard' },
  { value: 'EXPRESS', label: 'Express' },
];
const COUNTED_STATUSES: readonly ExecutionStatus[] = [
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'TIMED_OUT',
  'ABORTED',
];
const FILTER_COLUMNS = [
  { colspan: { default: 12, s: 8 } },
  { colspan: { default: 12, s: 4 } },
] as const;

const CREATION_DATE_COLUMN: TableProps.ColumnDefinition<StateMachineSummary> = {
  id: 'createdAt',
  header: 'Creation date',
  cell: ({ createdAt }) => formatTime(createdAt),
  sortingField: 'createdAt',
};
const COLUMNS: TableProps.ColumnDefinition<StateMachineSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => (
      <RouterLink href={stepFunctionsPaths.stateMachine(name)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => stateMachineTypeLabel(type),
    sortingField: 'type',
  },
  CREATION_DATE_COLUMN,
  { id: 'status', header: 'Status', cell: ({ status }) => stateMachineStatusLabel(status) },
];

/** An Express state machine keeps no list of its executions, so there is nothing to count. */
function countColumns(
  counts: ExecutionCounts | undefined,
): TableProps.ColumnDefinition<StateMachineSummary>[] {
  return COUNTED_STATUSES.map((status) => ({
    id: status,
    header: EXECUTION_STATUSES[status].label,
    cell: ({ name, type }) =>
      counts && type === 'STANDARD' ? (counts[name]?.[status] ?? 0) : EMPTY_VALUE,
  }));
}

function CreateButton({ variant }: { variant?: 'primary' }) {
  const followLink = useFollowLink();
  return (
    <Button variant={variant} href={stepFunctionsPaths.createStateMachine} onFollow={followLink}>
      Create state machine
    </Button>
  );
}

export function StateMachinesPage() {
  const followLink = useFollowLink();
  const stateMachines = useStateMachines();
  const { data, error, isPending, isFetching, refetch } = stateMachines;
  const [showsCounts, setShowsCounts] = useState(false);
  const counts = useExecutionCounts(showsCounts);
  const [type, setType] = useState(ANY_TYPE);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [nameToDelete, setNameToDelete] = useState<string | null>(null);

  const rows = useMemo(
    () => (data ?? []).filter((machine) => !type.value || machine.type === type.value),
    [data, type],
  );
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        fields: ['name'],
        empty: type.value ? (
          <EmptyState title="No matches" description="No state machine has this type." />
        ) : (
          <EmptyState
            title="No state machines"
            description="You have no state machines in this Region."
            action={<CreateButton />}
          />
        ),
        noMatch: <EmptyState title="No matches" description="We can't find a match." />,
      },
      sorting: { defaultState: { sortingColumn: CREATION_DATE_COLUMN, isDescending: true } },
      pagination: { pageSize },
      selection: { trackBy: 'name' },
    });
  // The selection keeps the row as it was when it was selected
  const selectedName = collectionProps.selectedItems?.[0]?.name;
  const selected = data?.find(({ name }) => name === selectedName);
  const hasNoChanges = !selected || isDeleting(selected);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="state machines"
          onRetry={() => void refetch()}
        />
      )}
      {counts.error && (
        <ResourceErrorAlert
          error={counts.error}
          resourceLabel="execution counts"
          onRetry={() => void counts.refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        variant="full-page"
        columnDefinitions={showsCounts ? [...COLUMNS, ...countColumns(counts.data)] : COLUMNS}
        trackBy="name"
        selectionType="single"
        stickyHeader
        resizableColumns
        loading={isPending}
        loadingText="Loading state machines"
        enableKeyboardNavigation
        empty={
          error && !data ? (
            <EmptyState
              title="Could not load state machines"
              description="The message above says why."
            />
          ) : (
            collectionProps.empty
          )
        }
        ariaLabels={{
          selectionGroupLabel: 'State machines selection',
          itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
          tableLabel: TITLE,
        }}
        header={
          <Header
            variant="h1"
            counter={data && `(${data.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="s" alignItems="center">
                <Toggle
                  checked={showsCounts}
                  onChange={({ detail }) => setShowsCounts(detail.checked)}
                >
                  View execution counts
                </Toggle>
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh state machines"
                  loading={(isFetching && !isPending) || counts.isFetching}
                  onClick={() => {
                    void refetch();
                    if (showsCounts) void counts.refetch();
                  }}
                />
                <Button
                  disabled={!selected}
                  href={selected && stepFunctionsPaths.stateMachine(selected.name)}
                  onFollow={followLink}
                >
                  View details
                </Button>
                <Button
                  disabled={hasNoChanges}
                  href={selected && stepFunctionsPaths.editStateMachine(selected.name)}
                  onFollow={followLink}
                >
                  Edit
                </Button>
                <Button
                  disabled={!selected}
                  href={selected && stepFunctionsPaths.copyStateMachine(selected.name)}
                  onFollow={followLink}
                >
                  Copy to new
                </Button>
                <Button
                  disabled={hasNoChanges}
                  onClick={() => selected && setNameToDelete(selected.name)}
                >
                  Delete
                </Button>
                <CreateButton variant="primary" />
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        filter={
          <Grid gridDefinition={FILTER_COLUMNS}>
            <TextFilter
              {...filterProps}
              filteringPlaceholder={SEARCH_LABEL}
              filteringAriaLabel={SEARCH_LABEL}
              countText={matchCountText(filteredItemsCount)}
            />
            <Select
              ariaLabel="Type"
              options={TYPE_OPTIONS}
              selectedOption={type}
              onChange={({ detail }) => setType(detail.selectedOption)}
            />
          </Grid>
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="state machines"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {nameToDelete !== null && (
        <DeleteStateMachineModal
          name={nameToDelete}
          onDismiss={() => setNameToDelete(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
