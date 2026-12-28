import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../../components/RouterLink';
import { TablePreferences } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { ActionLink } from '../../../../components/ActionLink';
import { useLogStreams } from '../logs-queries';
import type { LogStreamSummary } from '../logs-types';
import { CreateLogStreamModal } from './CreateLogStreamModal';
import { DeleteLogStreamsModal } from './DeleteLogStreamsModal';

const RESOURCE_LABEL = 'log streams';
/** One page holds a whole DescribeLogStreams batch, as the console's 40 streams on one page. */
const LOG_STREAMS_PAGE_SIZE = 50;

/** Streams without events sort after every stream that has one. */
function lastEventSortValue(stream: LogStreamSummary): number {
  return stream.lastEventTime ? Date.parse(stream.lastEventTime) : Number.NEGATIVE_INFINITY;
}

const LAST_EVENT_TIME_COLUMN: TableProps.ColumnDefinition<LogStreamSummary> = {
  id: 'lastEventTime',
  header: 'Last event time',
  cell: (stream) => formatDateTime(stream.lastEventTime),
  sortingComparator: (first, second) => lastEventSortValue(first) - lastEventSortValue(second),
};

function buildColumns(logGroupName: string): TableProps.ColumnDefinition<LogStreamSummary>[] {
  return [
    {
      id: 'name',
      header: 'Log stream',
      cell: (stream) => (
        <RouterLink href={cloudwatchPaths.logStream(logGroupName, stream.name)}>
          {stream.name}
        </RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    LAST_EVENT_TIME_COLUMN,
  ];
}

function matchesStream(stream: LogStreamSummary, filterText: string, isExactMatch: boolean) {
  const searchText = filterText.trim();
  if (isExactMatch) {
    return stream.name.includes(searchText);
  }
  return stream.name.toLowerCase().includes(searchText.toLowerCase());
}

function formatCounter(loadedCount: number, hasMore: boolean, selectedCount: number): string {
  const total = `${loadedCount}${hasMore ? '+' : ''}`;
  return selectedCount > 0 ? `(${selectedCount}/${total})` : `(${total})`;
}

export function LogStreamsTab({ logGroupName }: { logGroupName: string }) {
  const followLink = useFollowLink();
  const [filterText, setFilterText] = useState('');
  // Set by Enter: the server's prefix search, for streams that are not loaded yet.
  const [serverPrefix, setServerPrefix] = useState('');
  const [isExactMatch, setIsExactMatch] = useState(false);
  const [pageSize, setPageSize] = useState(LOG_STREAMS_PAGE_SIZE);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingStreams, setDeletingStreams] = useState<readonly LogStreamSummary[]>([]);
  const streamsQuery = useLogStreams(logGroupName, serverPrefix);
  const { error, isPending, isFetching, refetch, hasNextPage, fetchNextPage } = streamsQuery;
  const isFetchingNextPage = streamsQuery.isFetchingNextPage;
  const loadedStreams = streamsQuery.data?.pages.flatMap((page) => page.logStreams) ?? [];
  const columns = buildColumns(logGroupName);
  const filteredStreams = loadedStreams.filter((stream) =>
    matchesStream(stream, filterText, isExactMatch),
  );

  const { items, actions, collectionProps, paginationProps } = useCollection(filteredStreams, {
    pagination: { pageSize },
    sorting: { defaultState: { sortingColumn: LAST_EVENT_TIME_COLUMN, isDescending: true } },
    selection: { trackBy: 'name' },
  });
  const selectedStreams = collectionProps.selectedItems ?? [];

  function runPrefixSearch(): void {
    const prefix = filterText.trim();
    // Every stream is loaded already unless the server has more pages or a search is active
    if (hasNextPage || serverPrefix || !prefix) {
      setServerPrefix(prefix);
    }
  }

  function clearFilter(): void {
    setFilterText('');
    setServerPrefix('');
  }

  const isFiltered = filterText.trim() !== '' || serverPrefix !== '';
  const loadMoreLink = hasNextPage ? (
    <ActionLink onClick={() => void fetchNextPage()} ariaLabel="Load more log streams">
      {isFetchingNextPage ? 'Loading...' : 'Load more.'}
    </ActionLink>
  ) : null;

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
        columnDefinitions={columns}
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy="name"
        loading={isPending}
        loadingText="Loading log streams"
        ariaLabels={{
          selectionGroupLabel: 'Log stream selection',
          allItemsSelectionLabel: () =>
            selectedStreams.length > 0
              ? `${selectedStreams.length} log streams selected`
              : 'No log streams selected',
          itemSelectionLabel: ({ selectedItems }, stream) =>
            selectedItems.includes(stream)
              ? `${stream.name} is selected`
              : `${stream.name} is not selected`,
          tableLabel: 'Log streams',
        }}
        header={
          <Header
            variant="h2"
            counter={formatCounter(loadedStreams.length, hasNextPage, selectedStreams.length)}
            description={<>By default, we only load the most recent log streams. {loadMoreLink}</>}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending && !isFetchingNextPage}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selectedStreams.length === 0}
                  onClick={() => setDeletingStreams(selectedStreams)}
                >
                  Delete
                </Button>
                <Button onClick={() => setIsCreateModalOpen(true)}>Create log stream</Button>
                <Button href={cloudwatchPaths.searchLogGroup(logGroupName)} onFollow={followLink}>
                  Search all log streams
                </Button>
              </SpaceBetween>
            }
          >
            Log streams
          </Header>
        }
        filter={
          <div className="lc-logs-filter-row">
            <div className="lc-logs-filter-input">
              <Input
                type="search"
                value={filterText}
                placeholder={
                  hasNextPage
                    ? 'Filter loaded log streams or try prefix search'
                    : 'Filter log streams or try prefix search'
                }
                ariaLabel="Filter log streams or try prefix search"
                clearAriaLabel="Clear filter"
                onChange={({ detail }) => {
                  setFilterText(detail.value);
                  if (!detail.value) setServerPrefix('');
                }}
                onKeyDown={({ detail }) => {
                  if (detail.key === 'Enter') runPrefixSearch();
                }}
              />
            </div>
            <Checkbox
              checked={isExactMatch}
              ariaLabel="exact match"
              onChange={({ detail }) => setIsExactMatch(detail.checked)}
            >
              Exact match
            </Checkbox>
          </div>
        }
        empty={
          isFiltered ? (
            <EmptyState
              title="No matches"
              description="No log streams match the filter."
              action={<Button onClick={clearFilter}>Clear filter</Button>}
            />
          ) : (
            <EmptyState
              title="No log streams"
              description="This log group has no log streams."
              action={<Button onClick={() => setIsCreateModalOpen(true)}>Create log stream</Button>}
            />
          )
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber} of all pages`,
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
      {isCreateModalOpen && (
        <CreateLogStreamModal
          logGroupName={logGroupName}
          onDismiss={() => setIsCreateModalOpen(false)}
        />
      )}
      {deletingStreams.length > 0 && (
        <DeleteLogStreamsModal
          logGroupName={logGroupName}
          logStreamNames={deletingStreams.map((stream) => stream.name)}
          onDeleted={() => actions.setSelectedItems([])}
          onDismiss={() => setDeletingStreams([])}
        />
      )}
    </SpaceBetween>
  );
}
