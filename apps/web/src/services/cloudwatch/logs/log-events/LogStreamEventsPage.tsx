import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import type { TimeZoneMode } from '../logs-format';
import {
  EVENTS_PAGE_SIZE,
  logsQueryKeys,
  useFilteredEvents,
  useStreamEvents,
} from '../logs-queries';
import { LoadMoreNotice, NewerEventsNotice, OlderEventsNotice } from './EventNotices';
import { DEFAULT_EVENTS_DISPLAY, type EventsDisplay } from './log-events-model';
import { LogEventsFilterBar } from './LogEventsFilterBar';
import { LogEventsHeader } from './LogEventsHeader';
import { LogEventsTable } from './LogEventsTable';
import { useEventsTimeRange } from './use-events-time-range';

import '../logs.css';

/**
 * A stream's events. Without a filter it pages through GetLogEvents from the newest events;
 * Enter in the filter switches to FilterLogEvents on this stream.
 */
export function LogStreamEventsPage() {
  const { group: logGroupName = '', stream: logStreamName = '' } = useParams();
  const queryClient = useQueryClient();
  const [filterText, setFilterText] = useState('');
  const [filterPattern, setFilterPattern] = useState('');
  const timeRange = useEventsTimeRange();
  const { range } = timeRange;
  const [timeZone, setTimeZone] = useState<TimeZoneMode>('utc');
  const [display, setDisplay] = useState<EventsDisplay>(DEFAULT_EVENTS_DISPLAY);
  const isFiltering = filterPattern !== '';

  const streamEvents = useStreamEvents(logGroupName, logStreamName, range);
  const filterOptions = { filterPattern, logStreamNames: [logStreamName], ...range };
  const filteredEvents = useFilteredEvents(logGroupName, filterOptions, isFiltering);
  const activeQuery = isFiltering ? filteredEvents : streamEvents;
  const { error } = activeQuery;

  function changeFilterText(nextText: string): void {
    setFilterText(nextText);
    // Clearing the field goes back to the stream's events, as the console's clear button does
    if (!nextText) setFilterPattern('');
  }

  function refresh(): void {
    // A quick range ends now, so it moves forward; the query restarts from the newest events
    const nextRange = timeRange.refreshRange();
    const queryKey = isFiltering
      ? logsQueryKeys.filteredEvents(logGroupName, { ...filterOptions, ...nextRange })
      : logsQueryKeys.streamEvents(logGroupName, logStreamName, nextRange);
    void queryClient.resetQueries({ queryKey, exact: true });
  }

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Log stream not found"
        message={`The log stream ${logStreamName} does not exist in the log group ${logGroupName}.`}
        backHref={cloudwatchPaths.logGroup(logGroupName)}
        backText={`Go to ${logGroupName}`}
      />
    );
  }

  const streamPages = streamEvents.data?.pages ?? [];
  const hasOlder = (streamPages[0]?.events.length ?? 0) >= EVENTS_PAGE_SIZE;
  const events = isFiltering
    ? (filteredEvents.data?.pages.flatMap((page) => page.events) ?? [])
    : streamPages.flatMap((page) => page.events);

  const topNotice = isFiltering ? null : (
    <OlderEventsNotice
      isLoading={streamEvents.isFetchingPreviousPage}
      hasOlder={hasOlder}
      onLoad={() => void streamEvents.fetchPreviousPage()}
    />
  );
  let bottomNotice = null;
  if (!isFiltering) {
    bottomNotice = (
      <NewerEventsNotice
        isLoading={streamEvents.isFetchingNextPage}
        onResume={() => void streamEvents.fetchNextPage()}
      />
    );
  } else if (filteredEvents.hasNextPage) {
    bottomNotice = (
      <LoadMoreNotice
        isLoading={filteredEvents.isFetchingNextPage}
        onLoad={() => void filteredEvents.fetchNextPage()}
      />
    );
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="log events"
          onRetry={() => void activeQuery.refetch()}
        />
      )}
      <LogEventsTable
        logGroupName={logGroupName}
        events={events}
        timeZone={timeZone}
        display={display}
        topNotice={activeQuery.isPending ? null : topNotice}
        bottomNotice={activeQuery.isPending ? null : bottomNotice}
        isLoading={activeQuery.isPending && !error}
        header={
          <LogEventsHeader
            isRefreshing={
              activeQuery.isRefetching &&
              !activeQuery.isFetchingNextPage &&
              !activeQuery.isFetchingPreviousPage
            }
            onRefresh={refresh}
            events={events}
            timeZone={timeZone}
            exportName={logStreamName}
            startTailingHref={cloudwatchPaths.liveTailFor({
              logGroupNames: [logGroupName],
              logStreamNames: [logStreamName],
              filterPattern: filterPattern || undefined,
            })}
            createMetricFilterHref={
              isFiltering ? cloudwatchPaths.createMetricFilter(logGroupName, filterPattern) : null
            }
          />
        }
        filter={
          <LogEventsFilterBar
            filterText={filterText}
            onFilterTextChange={changeFilterText}
            onSearch={() => setFilterPattern(filterText.trim())}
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
