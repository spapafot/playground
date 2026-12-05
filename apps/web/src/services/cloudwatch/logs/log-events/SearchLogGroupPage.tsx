import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { cloudwatchPaths, FILTER_PATTERN_SEARCH_PARAM } from '../../cloudwatch-paths';
import type { TimeZoneMode } from '../logs-format';
import { logsQueryKeys, useFilteredEvents } from '../logs-queries';
import type { TimeRange } from '../logs-types';
import { LoadMoreNotice } from './EventNotices';
import { toTimeRange } from './log-events-model';
import { LogEventsFilterBar } from './LogEventsFilterBar';
import { LogEventsHeader } from './LogEventsHeader';
import { LogEventsTable } from './LogEventsTable';

import '../logs.css';

/**
 * "Search log group": FilterLogEvents across every stream of the group, oldest first. The
 * pattern lives in the URL so a search can be linked to.
 */
export function SearchLogGroupPage() {
  const { group: logGroupName = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterPattern = searchParams.get(FILTER_PATTERN_SEARCH_PARAM) ?? '';
  const queryClient = useQueryClient();
  const [filterText, setFilterText] = useState(filterPattern);
  const [rangeId, setRangeId] = useState<string | null>(null);
  const [range, setRange] = useState<TimeRange>({});
  const [timeZone, setTimeZone] = useState<TimeZoneMode>('utc');

  const filterOptions = { filterPattern, ...range };
  const filteredEvents = useFilteredEvents(logGroupName, filterOptions);
  const { error, isPending, hasNextPage, isFetchingNextPage } = filteredEvents;

  function search(pattern: string): void {
    setSearchParams(pattern ? { [FILTER_PATTERN_SEARCH_PARAM]: pattern } : {}, { replace: true });
  }

  function changeFilterText(nextText: string): void {
    setFilterText(nextText);
    if (!nextText) search('');
  }

  function changeRange(nextRangeId: string | null): void {
    setRangeId(nextRangeId);
    setRange(toTimeRange(nextRangeId));
  }

  function refresh(): void {
    const nextRange = toTimeRange(rangeId);
    setRange(nextRange);
    void queryClient.resetQueries({
      queryKey: logsQueryKeys.filteredEvents(logGroupName, { filterPattern, ...nextRange }),
      exact: true,
    });
  }

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Log group not found"
        message={`The log group ${logGroupName} does not exist.`}
        backHref={cloudwatchPaths.logGroups}
        backText="Go to Log management"
      />
    );
  }

  const events = filteredEvents.data?.pages.flatMap((page) => page.events) ?? [];
  const bottomNotice =
    hasNextPage && !isPending ? (
      <LoadMoreNotice
        isLoading={isFetchingNextPage}
        onLoad={() => void filteredEvents.fetchNextPage()}
      />
    ) : null;

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="log events"
          onRetry={() => void filteredEvents.refetch()}
        />
      )}
      <LogEventsTable
        logGroupName={logGroupName}
        events={events}
        timeZone={timeZone}
        showStreamColumn
        bottomNotice={bottomNotice}
        isLoading={isPending && !error}
        header={
          <LogEventsHeader
            isRefreshing={filteredEvents.isRefetching && !isFetchingNextPage}
            onRefresh={refresh}
          />
        }
        filter={
          <LogEventsFilterBar
            filterText={filterText}
            onFilterTextChange={changeFilterText}
            onSearch={() => search(filterText.trim())}
            rangeId={rangeId}
            onRangeChange={changeRange}
            timeZone={timeZone}
            onTimeZoneChange={setTimeZone}
          />
        }
        empty={
          <EmptyState
            title="No events found"
            description="No events match the filter pattern in the selected time range."
          />
        }
      />
    </SpaceBetween>
  );
}
