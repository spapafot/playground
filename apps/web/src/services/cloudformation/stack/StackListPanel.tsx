import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { formatTime } from '../cloudformation-format';
import { useStacks } from '../cloudformation-queries';
import type { StackSummary } from '../cloudformation-types';
import { PAGINATION_LABELS } from '../components/pagination-labels';
import { StackStatus } from '../components/StackStatus';
import { type StackListFilters, useStackCollection } from '../stacks/stack-list';
import { NestedToggle, StatusFilterSelect } from '../stacks/StackListFilterFields';

interface StackListPanelProps {
  filters: StackListFilters;
  activeStackId: string;
  onSelect: (stack: StackSummary) => void;
  onClose: () => void;
}

/** The list beside an open stack, to go from one stack to the next. */
export function StackListPanel({ filters, activeStackId, onSelect, onClose }: StackListPanelProps) {
  const { data: stacks, error, isPending, isFetching, refetch } = useStacks();
  const { items, collectionProps, filterProps, paginationProps, ...collection } =
    useStackCollection(stacks ?? [], filters, {
      empty: <EmptyState title="No stacks" description="No stacks match the filters." />,
      noMatch: <EmptyState title="No matches" description="No stacks match the search." />,
    });

  return (
    <Table
      {...collectionProps}
      // The console sorts this list without saying so in its header
      sortingColumn={undefined}
      items={items}
      trackBy="id"
      selectionType="single"
      selectedItems={items.filter(({ id, name }) => id === activeStackId || name === activeStackId)}
      onSelectionChange={({ detail }) => {
        const [stack] = detail.selectedItems;
        if (stack) onSelect(stack);
      }}
      onRowClick={({ detail }) => onSelect(detail.item)}
      loading={isPending}
      loadingText="Loading stacks"
      wrapLines
      ariaLabels={{
        selectionGroupLabel: 'Stack selection',
        itemSelectionLabel: (_selection, { name }) => `Open ${name}`,
        tableLabel: 'Stacks',
      }}
      columnDefinitions={[
        {
          id: 'stack',
          header: 'Stacks',
          isRowHeader: true,
          cell: ({ name, parentId, createdTime, status }) => (
            <SpaceBetween size="xxs">
              <SpaceBetween direction="horizontal" size="xs">
                <span>{name}</span>
                {parentId && <Badge>NESTED</Badge>}
              </SpaceBetween>
              <Box variant="small">{formatTime(createdTime)}</Box>
              <StackStatus status={status} />
            </SpaceBetween>
          ),
        },
      ]}
      empty={
        error && !stacks ? (
          <ResourceErrorAlert error={error} resourceLabel="stacks" onRetry={() => void refetch()} />
        ) : (
          collectionProps.empty
        )
      }
      header={
        <Header
          variant="h2"
          counter={stacks && `(${collection.allPageItems.length})`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh stacks"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              <Button
                variant="icon"
                iconName="close"
                ariaLabel="Close the list of stacks"
                onClick={onClose}
              />
            </SpaceBetween>
          }
        >
          Stacks
        </Header>
      }
      filter={
        <SpaceBetween size="xs">
          <div className="cloudformation-panel-filters">
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search by stack name"
              filteringAriaLabel="Search by stack name"
              countText={matchCountText(collection.filteredItemsCount)}
            />
            <StatusFilterSelect filters={filters} />
          </div>
          <NestedToggle filters={filters} />
        </SpaceBetween>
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
  );
}
