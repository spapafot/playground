import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  formatProtocol,
  SUBSCRIPTION_STATUS_TYPES,
  subscriptionKey,
  topicNameFromArn,
} from '../sns-format';
import { snsPaths } from '../sns-paths';
import { useCreateSubscription, useSubscriptions, useTopicSubscriptions } from '../sns-queries';
import type { SubscriptionProtocol, SubscriptionSummary } from '../sns-types';
import { ConfirmSubscriptionModal } from './ConfirmSubscriptionModal';
import { DeleteSubscriptionsModal } from './DeleteSubscriptionsModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'subscriptions';
const PENDING_ID_TEXT = 'Pending confirmation';

export interface SubscriptionsTableProps {
  /**
   * Given on the topic page: lists that topic's subscriptions in a container-variant table
   * without the Topic column, and prefills the topic in Create subscription. Left out on the
   * Subscriptions page, which lists every subscription in a full-page table.
   */
  topicArn?: string;
}

/** Pending subscriptions have no ID; they sort after the others. */
function compareIds(first: SubscriptionSummary, second: SubscriptionSummary): number {
  if (first.id === second.id) return 0;
  if (first.id === null) return 1;
  if (second.id === null) return -1;
  return first.id.localeCompare(second.id);
}

function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

function matchesSearch(subscription: SubscriptionSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    subscription.id ?? PENDING_ID_TEXT,
    subscription.endpoint,
    subscription.status,
    subscription.protocol,
    topicNameFromArn(subscription.topicArn),
  ].some((field) => field.toLowerCase().includes(searchText));
}

const ID_COLUMN: TableProps.ColumnDefinition<SubscriptionSummary> = {
  id: 'id',
  header: 'ID',
  cell: (subscription) =>
    subscription.arn ? (
      <RouterLink href={snsPaths.subscription(subscription.arn)}>{subscription.id}</RouterLink>
    ) : (
      PENDING_ID_TEXT
    ),
  sortingComparator: compareIds,
  isRowHeader: true,
};

const SHARED_COLUMNS: TableProps.ColumnDefinition<SubscriptionSummary>[] = [
  ID_COLUMN,
  {
    id: 'endpoint',
    header: 'Endpoint',
    cell: (subscription) => subscription.endpoint,
    sortingField: 'endpoint',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (subscription) => (
      <StatusIndicator type={SUBSCRIPTION_STATUS_TYPES[subscription.status]}>
        {subscription.status}
      </StatusIndicator>
    ),
    sortingField: 'status',
  },
  {
    id: 'protocol',
    header: 'Protocol',
    cell: (subscription) => formatProtocol(subscription.protocol),
    sortingField: 'protocol',
  },
];

const TOPIC_COLUMN: TableProps.ColumnDefinition<SubscriptionSummary> = {
  id: 'topic',
  header: 'Topic',
  cell: (subscription) => (
    <RouterLink href={snsPaths.topic(subscription.topicArn)}>
      {topicNameFromArn(subscription.topicArn)}
    </RouterLink>
  ),
  sortingComparator: (first, second) =>
    topicNameFromArn(first.topicArn).localeCompare(topicNameFromArn(second.topicArn)),
};

interface SubscriptionsTableViewProps extends SubscriptionsTableProps {
  query: UseQueryResult<SubscriptionSummary[], ApiError>;
}

function SubscriptionsTableView({ topicArn, query }: SubscriptionsTableViewProps) {
  const isTopicTable = topicArn !== undefined;
  const { data: subscriptions, error, isPending, isFetching, refetch } = query;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const reportError = useReportError();
  const requestConfirmation = useCreateSubscription();
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [subscriptionToConfirm, setSubscriptionToConfirm] = useState<SubscriptionSummary | null>(
    null,
  );
  const createPath = snsPaths.createSubscription(topicArn);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(subscriptions ?? [], {
      filtering: {
        filteringFunction: matchesSearch,
        empty: (
          <EmptyState
            title="No subscriptions"
            description="No subscriptions found."
            action={<Button onClick={() => navigate(createPath)}>Create subscription</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No subscriptions match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: ID_COLUMN } },
      selection: { trackBy: subscriptionKey },
    });

  // The collection keeps the rows as they were when the user selected them
  const selectedKeys = new Set(collectionProps.selectedItems?.map(subscriptionKey));
  const selectedSubscriptions = (subscriptions ?? []).filter((subscription) =>
    selectedKeys.has(subscriptionKey(subscription)),
  );
  const selectedArns = selectedSubscriptions.flatMap((subscription) =>
    subscription.arn ? [subscription.arn] : [],
  );
  const singleSelection =
    selectedSubscriptions.length === 1 ? (selectedSubscriptions[0] ?? null) : null;
  const hasPendingSelection = selectedSubscriptions.some((subscription) => !subscription.arn);
  const canDelete = selectedSubscriptions.length > 0 && !hasPendingSelection;
  const canConfirm = singleSelection !== null && singleSelection.arn === null;

  /** Subscribing the same endpoint again makes SNS send the confirmation message once more. */
  function sendConfirmationRequest(subscription: SubscriptionSummary): void {
    requestConfirmation.mutate(
      {
        topicArn: subscription.topicArn,
        protocol: subscription.protocol as SubscriptionProtocol,
        endpoint: subscription.endpoint,
      },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Confirmation request sent to ${subscription.endpoint}.`,
          }),
        onError: (error) => reportError(error, 'Failed to request confirmation'),
      },
    );
  }

  const headerActions = (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        iconName="refresh"
        ariaLabel="Refresh subscriptions"
        loading={isFetching && !isPending}
        onClick={() => void refetch()}
      />
      <Button
        disabled={!singleSelection?.arn}
        onClick={() =>
          singleSelection?.arn && navigate(snsPaths.editSubscription(singleSelection.arn))
        }
      >
        Edit
      </Button>
      <Button
        disabled={!canDelete}
        disabledReason={
          hasPendingSelection ? 'Subscriptions pending confirmation cannot be deleted.' : undefined
        }
        onClick={() => setIsDeleteModalOpen(true)}
      >
        Delete
      </Button>
      <Button
        disabled={!canConfirm}
        loading={requestConfirmation.isPending}
        onClick={() => singleSelection && sendConfirmationRequest(singleSelection)}
      >
        Request confirmation
      </Button>
      <Button disabled={!canConfirm} onClick={() => setSubscriptionToConfirm(singleSelection)}>
        Confirm subscription
      </Button>
      <Button variant="primary" onClick={() => navigate(createPath)}>
        Create subscription
      </Button>
    </SpaceBetween>
  );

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
        columnDefinitions={isTopicTable ? SHARED_COLUMNS : [...SHARED_COLUMNS, TOPIC_COLUMN]}
        variant={isTopicTable ? 'container' : 'full-page'}
        stickyHeader={!isTopicTable}
        selectionType="multi"
        trackBy={subscriptionKey}
        loading={isPending}
        loadingText="Loading subscriptions"
        resizableColumns
        // IDs and ARNs are long; truncating them hides what tells the rows apart
        wrapLines
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Subscription selection',
          allItemsSelectionLabel: () => 'Select all subscriptions',
          itemSelectionLabel: (_selection, subscription) =>
            `Select ${subscription.id ?? `${subscription.endpoint} (pending confirmation)`}`,
          tableLabel: 'Subscriptions',
        }}
        header={
          <Header
            variant={isTopicTable ? 'h2' : 'awsui-h1-sticky'}
            counter={formatCounter(subscriptions?.length ?? 0, selectedSubscriptions.length)}
            actions={headerActions}
          >
            Subscriptions
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search subscriptions"
            countText={matchCountText(filteredItemsCount)}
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
      {subscriptionToConfirm && (
        <ConfirmSubscriptionModal
          subscription={subscriptionToConfirm}
          onDismiss={() => setSubscriptionToConfirm(null)}
        />
      )}
      {isDeleteModalOpen && (
        <DeleteSubscriptionsModal
          subscriptionArns={selectedArns}
          onDeleted={() => actions.setSelectedItems([])}
          onDismiss={() => setIsDeleteModalOpen(false)}
        />
      )}
    </SpaceBetween>
  );
}

function TopicSubscriptionsTable({ topicArn }: { topicArn: string }) {
  const query = useTopicSubscriptions(topicArn);
  return <SubscriptionsTableView topicArn={topicArn} query={query} />;
}

function AllSubscriptionsTable() {
  const query = useSubscriptions();
  return <SubscriptionsTableView query={query} />;
}

export function SubscriptionsTable({ topicArn }: SubscriptionsTableProps) {
  return topicArn === undefined ? (
    <AllSubscriptionsTable />
  ) : (
    <TopicSubscriptionsTable topicArn={topicArn} />
  );
}
