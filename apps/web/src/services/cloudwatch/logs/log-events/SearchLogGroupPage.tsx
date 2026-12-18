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
import { LoadMoreNotice } from './EventNotices';
import { DEFAULT_EVENTS_DISPLAY, type EventsDisplay } from './log-events-model';
import { LogEventsFilterBar } from './LogEventsFilterBar';
import { LogEventsHeader } from './LogEventsHeader';
import { LogEventsTable } from './LogEventsTable';
import { useEventsTimeRange } from './use-events-time-range';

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
  const timeRange = useEventsTimeRange();
  const { range } = timeRange;
  const [timeZone, setTimeZone] = useState<TimeZoneMode>('utc');
  const [display, setDisplay] = useState<EventsDisplay>(DEFAULT_EVENTS_DISPLAY);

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

  function refresh(): void {
    const nextRange = timeRange.refreshRange();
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
        display={display}
        showStreamColumn
        bottomNotice={bottomNotice}
        isLoading={isPending && !error}
        header={
          <LogEventsHeader
            isRefreshing={filteredEvents.isRefetching && !isFetchingNextPage}
            onRefresh={refresh}
            events={events}
            timeZone={timeZone}
            exportName={logGroupName}
            startTailingHref={cloudwatchPaths.liveTailFor({
              logGroupNames: [logGroupName],
              filterPattern: filterPattern || undefined,
            })}
            createMetricFilterHref={
              filterPattern ? cloudwatchPaths.createMetricFilter(logGroupName, filterPattern) : null
            }
          />
        }
        filter={
          <LogEventsFilterBar
            filterText={filterText}
            onFilterTextChange={changeFilterText}
            onSearch={() => search(filterText.trim())}
            rangeId={timeRange.rangeId}
            onRangeChange={timeRange.selectQuickRange}
            customRange={timeRange.customRange}
            onCustomRangeChange={timeRange.selectCustomRange}
            timeZone={timeZone}
            onTimeZoneChange={setTimeZone}
            display={display}
            onDisplayChange={setDisplay}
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
