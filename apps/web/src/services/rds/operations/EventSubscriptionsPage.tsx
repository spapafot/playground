import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { DeleteGroupsModal } from '../groups/components/DeleteGroupsModal';
import {
  formatCounter,
  matchesCountText,
  NoMatch,
  PAGINATION_LABELS,
} from '../groups/components/table-parts';
import { rdsPaths } from '../rds-paths';
import { formatSourceType, formatYesNo } from './operations-format';
import { useDeleteEventSubscription, useEventSubscriptions } from './operations-queries';
import type { EventSubscription } from './operations-types';
import { TitleOnlyEmptyState } from './TitleOnlyEmptyState';

const RESOURCE_LABEL = 'event subscriptions';
// Wide enough for a generated name, so "Enabled" stays in view without scrolling
const NAME_COLUMN_WIDTH = 420;
const VALUE_COLUMN_WIDTH = 200;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<EventSubscription>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (subscription) => subscription.name,
    sortingField: 'name',
    isRowHeader: true,
    width: NAME_COLUMN_WIDTH,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (subscription) => <RdsStatusIndicator status={subscription.status} />,
    sortingField: 'status',
    width: VALUE_COLUMN_WIDTH,
  },
  {
    id: 'sourceType',
    header: 'Source Type',
    cell: (subscription) => formatSourceType(subscription.sourceType),
    sortingComparator: (left, right) =>
      formatSourceType(left.sourceType).localeCompare(formatSourceType(right.sourceType)),
    width: VALUE_COLUMN_WIDTH,
  },
  {
    id: 'enabled',
    header: 'Enabled',
    cell: (subscription) => formatYesNo(subscription.enabled),
    sortingField: 'enabled',
  },
];

function matchesSubscription(subscription: EventSubscription, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    subscription.name,
    subscription.status,
    formatSourceType(subscription.sourceType),
    subscription.snsTopicArn,
  ].some((field) => field.toLowerCase().includes(searchText));
}

export function EventSubscriptionsPage() {
  const { data: subscriptions, error, isPending, isFetching, refetch } = useEventSubscriptions();
  const deleteSubscription = useDeleteEventSubscription();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(subscriptions ?? [], {
      filtering: {
        filteringFunction: matchesSubscription,
        empty: <TitleOnlyEmptyState title="No event subscription found" />,
        noMatch: (
          <NoMatch resourceLabel={RESOURCE_LABEL} onClear={() => actions.setFiltering('')} />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name', keepSelection: true },
    });
  const selectedNames = new Set(collectionProps.selectedItems?.map(({ name }) => name));
  const selected = (subscriptions ?? []).filter(({ name }) => selectedNames.has(name));
  const [onlySelected] = selected;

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
        loadingText="Loading event subscriptions"
        ariaLabels={{
          selectionGroupLabel: 'Event subscription selection',
          allItemsSelectionLabel: () => 'Select all event subscriptions',
          itemSelectionLabel: (_selection, subscription) => `Select ${subscription.name}`,
          tableLabel: 'Event subscriptions',
        }}
        header={
          <Header
            variant="h2"
            headingTagOverride="h1"
            counter={formatCounter(subscriptions?.length ?? 0, selected.length)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selected.length !== 1 || !onlySelected}
                  onClick={() =>
                    onlySelected && navigate(rdsPaths.editEventSubscription(onlySelected.name))
                  }
                >
                  Edit
                </Button>
                <Button disabled={selected.length === 0} onClick={() => setIsDeleteOpen(true)}>
                  Delete
                </Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(rdsPaths.createEventSubscription)}
                >
                  Create event subscription
                </Button>
              </SpaceBetween>
            }
          >
            Event subscriptions
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter by event subscription"
            filteringAriaLabel="Filter by event subscription"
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
          resourceLabel="event subscription"
          groups={selected}
          nameOf={(subscription) => subscription.name}
          deleteGroup={(subscription) => deleteSubscription.mutateAsync(subscription.name)}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={(deleted) =>
            actions.setSelectedItems(
              selected.filter((subscription) =>
                deleted.every((gone) => gone.name !== subscription.name),
              ),
            )
          }
        />
      )}
    </SpaceBetween>
  );
}
