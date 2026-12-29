import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

import './stacks.css';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { formatTime } from '../cloudformation-format';
import { cloudformationPaths } from '../cloudformation-paths';
import { useStacks } from '../cloudformation-queries';
import type { StackSummary } from '../cloudformation-types';
import { PAGINATION_LABELS } from '../components/pagination-labels';
import { StackActions } from '../components/StackActions';
import { StackStatus } from '../components/StackStatus';
import { byCreatedTime, useStackCollection, useStackListFilters } from './stack-list';
import { NestedToggle, StatusFilterSelect } from './StackListFilterFields';

function columnsOf(
  keepFilters: (path: string) => string,
): TableProps.ColumnDefinition<StackSummary>[] {
  return [
    {
      id: 'name',
      header: 'Stack name',
      cell: ({ id, name, parentId }) => (
        <SpaceBetween direction="horizontal" size="xs">
          <RouterLink href={keepFilters(cloudformationPaths.stack(id))}>{name}</RouterLink>
          {parentId && <Badge>NESTED</Badge>}
        </SpaceBetween>
      ),
      isRowHeader: true,
      width: 300,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ status }) => <StackStatus status={status} />,
      width: 280,
    },
    {
      id: 'createdTime',
      header: 'Created time',
      cell: ({ createdTime }) => formatTime(createdTime),
      sortingField: 'createdTime',
      sortingComparator: byCreatedTime,
      width: 250,
    },
    {
      id: 'description',
      header: 'Description',
      cell: ({ description }) => description ?? EMPTY_VALUE,
      width: 340,
    },
  ];
}

export function StacksPage() {
  const { data: stacks, error, isPending, isFetching, refetch } = useStacks();
  const filters = useStackListFilters();
  const followLink = useFollowLink();
  const isUnfiltered = filters.status === 'active' && filters.showsNested;
  const { items, actions, collectionProps, filterProps, paginationProps, ...collection } =
    useStackCollection(stacks ?? [], filters, {
      empty: isUnfiltered ? (
        <EmptyState
          title="No stacks"
          description="No stacks to display"
          action={
            <Button variant="primary" href={cloudformationPaths.createStack} onFollow={followLink}>
              Create stack
            </Button>
          }
        />
      ) : (
        <EmptyState title="No stacks" description="No stacks match the filters." />
      ),
      noMatch: (
        <EmptyState
          title="No matches"
          description="No stacks match the search."
          action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    });
  // The current state of the row, or nothing once the row is gone
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  const selected = collection.allPageItems.find(({ id }) => id === selectedId);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="stacks" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnsOf(filters.keepIn)}
        variant="full-page"
        stickyHeader
        resizableColumns
        wrapLines
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading stacks"
        // "No stacks" would be wrong when the list could not be read
        empty={
          error && !stacks ? (
            <EmptyState title="Could not load stacks" description="The message above says why." />
          ) : (
            collectionProps.empty
          )
        }
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Stack selection',
          itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
          tableLabel: 'Stacks',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={
              stacks &&
              formatSelectionCounter(collection.allPageItems.length, selected !== undefined)
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh stacks"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <StackActions stack={selected} />
              </SpaceBetween>
            }
          >
            Stacks
          </Header>
        }
        filter={
          <div className="cloudformation-stack-filters">
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search by stack name"
              filteringAriaLabel="Search by stack name"
              countText={matchCountText(collection.filteredItemsCount)}
            />
            <StatusFilterSelect filters={filters} />
            <NestedToggle filters={filters} />
          </div>
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={collection.pageSize}
            resourceLabel="stacks"
            onPageSizeChange={collection.setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}
