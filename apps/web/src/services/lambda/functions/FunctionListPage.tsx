import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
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
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatRelativeTime, runtimeLabel } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useFunctions } from '../lambda-queries';
import type { FunctionSummary } from '../lambda-types';
import { DeleteFunctionModal } from './DeleteFunctionModal';

const RESOURCE_LABEL = 'functions';
const DELETE_ACTION_ID = 'delete';
// Every function the emulator runs is a standard (event) function
const FUNCTION_TYPE = 'Standard';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<FunctionSummary>[] = [
  {
    id: 'functionName',
    header: 'Function name',
    cell: (item) => (
      <RouterLink href={lambdaPaths.function(item.functionName)}>{item.functionName}</RouterLink>
    ),
    sortingField: 'functionName',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (item) => item.description || EMPTY_VALUE,
    sortingField: 'description',
  },
  {
    id: 'packageType',
    header: 'Package type',
    cell: (item) => item.packageType,
    sortingField: 'packageType',
  },
  {
    id: 'runtime',
    header: 'Runtime',
    cell: (item) => runtimeLabel(item.runtime),
    sortingField: 'runtime',
  },
  { id: 'type', header: 'Type', cell: () => FUNCTION_TYPE },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (item) => (
      <span title={formatDateTime(item.lastModified)}>{formatRelativeTime(item.lastModified)}</span>
    ),
    sortingField: 'lastModified',
  },
];

function matchesFunction(item: FunctionSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [item.functionName, item.description, item.packageType, runtimeLabel(item.runtime)].some(
    (field) => field.toLowerCase().includes(searchText),
  );
}

export function FunctionListPage() {
  const { data: functions, error, isPending, isFetching, refetch } = useFunctions();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const goToCreate = () => navigate(lambdaPaths.createFunction);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(functions ?? [], {
      filtering: {
        filteringFunction: matchesFunction,
        empty: (
          <EmptyState
            title="No functions"
            description="You do not have any functions."
            action={<Button onClick={goToCreate}>Create function</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No functions match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'functionName' },
    });

  const selectedFunctions = collectionProps.selectedItems ?? [];
  const totalCount = functions?.length ?? 0;
  const counter =
    selectedFunctions.length > 0
      ? `(${selectedFunctions.length}/${totalCount})`
      : `(${totalCount})`;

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
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType="multi"
        trackBy="functionName"
        loading={isPending}
        loadingText="Loading functions"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Function selection',
          allItemsSelectionLabel: () => 'Select all items',
          itemSelectionLabel: (_selection, item) => item.functionName,
          tableLabel: 'Event Functions',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={counter}
            description={
              <Box variant="span" color="text-body-secondary">
                Functions table allows you to query function details. Use Ctrl + K to start a
                in-console resource search.
              </Box>
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <ButtonDropdown
                  disabled={selectedFunctions.length === 0}
                  items={[{ id: DELETE_ACTION_ID, text: 'Delete' }]}
                  onItemClick={({ detail }) => {
                    if (detail.id === DELETE_ACTION_ID) setIsDeleteModalOpen(true);
                  }}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={goToCreate}>
                  Create Event Function
                </Button>
              </SpaceBetween>
            }
          >
            Event Functions
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search by attributes or search by keyword"
            filteringAriaLabel="Search functions"
            countText={`${filteredItemsCount ?? 0} matches`}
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
      {isDeleteModalOpen && selectedFunctions.length > 0 && (
        <DeleteFunctionModal
          functionNames={selectedFunctions.map((item) => item.functionName)}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
