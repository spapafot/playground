import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import {
  useDatabaseEvents,
  useDatabaseLogEvents,
  useDatabaseLogStreams,
} from './databases-queries';
import type { DatabaseEvent } from './databases-types';

function newestFirst(events: readonly DatabaseEvent[]): DatabaseEvent[] {
  return [...events].sort((first, second) =>
    (second.createdAt ?? '').localeCompare(first.createdAt ?? ''),
  );
}

function DatabaseLogs({ databaseName }: { databaseName: string }) {
  const streams = useDatabaseLogStreams(databaseName);
  const [chosenStream, setChosenStream] = useState<string | null>(null);
  const streamName = chosenStream ?? streams.data?.[0] ?? null;
  const logEvents = useDatabaseLogEvents(databaseName, streamName);
  const pages = logEvents.data?.pages ?? [];
  const events = pages.flatMap((page) => page.events);
  const lastPage = pages.at(-1);
  const hasReachedEnd = pages.length > 1 && lastPage?.events.length === 0;
  const streamOptions = (streams.data ?? []).map((stream) => ({ value: stream, label: stream }));

  if (streams.error) {
    return (
      <ResourceErrorAlert
        error={streams.error}
        resourceLabel="log streams"
        onRetry={() => void streams.refetch()}
      />
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Choose a log stream to read its events, oldest first."
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh database logs"
              disabled={!streamName}
              onClick={() => void logEvents.refetch()}
            />
          }
        >
          Database logs
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Log stream">
          <Select
            selectedOption={streamOptions.find((option) => option.value === streamName) ?? null}
            onChange={({ detail }) => setChosenStream(detail.selectedOption.value ?? null)}
            options={streamOptions}
            placeholder="Choose a log stream"
            statusType={streams.isPending ? 'loading' : 'finished'}
            loadingText="Loading log streams"
            empty="No log streams"
          />
        </FormField>
        {logEvents.error ? (
          <ResourceErrorAlert
            error={logEvents.error}
            resourceLabel="log events"
            onRetry={() => void logEvents.refetch()}
          />
        ) : (
          <Table
            variant="embedded"
            wrapLines
            items={events}
            loading={streams.isPending || (streamName !== null && logEvents.isPending)}
            loadingText="Loading log events"
            ariaLabels={{ tableLabel: 'Log events' }}
            columnDefinitions={[
              {
                id: 'time',
                header: 'Time',
                cell: (event) => formatDateTime(event.createdAt),
              },
              { id: 'message', header: 'Message', cell: (event) => event.message || EMPTY_VALUE },
            ]}
            empty={
              <EmptyState title="No events" description="This log stream has no events yet." />
            }
            footer={
              <SpaceBetween direction="horizontal" size="s" alignItems="center">
                <Button
                  disabled={!logEvents.hasNextPage}
                  loading={logEvents.isFetchingNextPage}
                  onClick={() => void logEvents.fetchNextPage()}
                >
                  Load more
                </Button>
                {hasReachedEnd && <Box color="text-status-inactive">No newer events.</Box>}
              </SpaceBetween>
            }
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function RecentEvents({ databaseName }: { databaseName: string }) {
  const events = useDatabaseEvents(databaseName);

  if (events.error) {
    return (
      <ResourceErrorAlert
        error={events.error}
        resourceLabel="events"
        onRetry={() => void events.refetch()}
      />
    );
  }

  const items = newestFirst(events.data ?? []);
  return (
    <Table
      wrapLines
      items={items}
      loading={events.isPending}
      loadingText="Loading events"
      header={
        <Header
          variant="h2"
          counter={`(${items.length})`}
          description="What happened to the database in the last 14 days, newest first."
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh events"
              onClick={() => void events.refetch()}
            />
          }
        >
          Recent events
        </Header>
      }
      columnDefinitions={[
        {
          id: 'time',
          header: 'Time',
          cell: (event) => formatDateTime(event.createdAt),
        },
        { id: 'event', header: 'Event', cell: (event) => event.message || EMPTY_VALUE },
        {
          id: 'category',
          header: 'Category',
          cell: (event) => event.categories.join(', ') || EMPTY_VALUE,
        },
      ]}
      empty={<EmptyState title="No events" description="Nothing has happened in 14 days." />}
    />
  );
}

/**
 * The Logs tab (built without a capture): one log stream at a time, read forward with
 * "Load more", then the database's recent events.
 */
export function LogsTab({ databaseName }: { databaseName: string }) {
  return (
    <SpaceBetween size="l">
      <DatabaseLogs databaseName={databaseName} />
      <RecentEvents databaseName={databaseName} />
    </SpaceBetween>
  );
}
