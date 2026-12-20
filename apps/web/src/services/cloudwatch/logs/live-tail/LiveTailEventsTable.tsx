import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { formatEventTimestamp, type TimeZoneMode } from '../logs-format';
import { highlightParts, type LiveTailEvent, MAX_LIVE_TAIL_EVENTS } from './live-tail-model';

const TIMESTAMP_COLUMN_WIDTH = 240;

function HighlightedMessage({ message, terms }: { message: string; terms: readonly string[] }) {
  return (
    <span className="lc-logs-event-text lc-logs-event-message lc-logs-event-message-wrapped">
      {highlightParts(message, terms).map((part, index) =>
        part.isHighlighted ? (
          <mark key={index} className="lc-live-tail-highlight">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </span>
  );
}

interface LiveTailEventsTableProps {
  events: LiveTailEvent[];
  highlightTerms: readonly string[];
  timeZone: TimeZoneMode;
  status: ReactNode;
  emptyDescription: string;
}

/** The events of the session, oldest first, as they arrive. */
export function LiveTailEventsTable({
  events,
  highlightTerms,
  timeZone,
  status,
  emptyDescription,
}: LiveTailEventsTableProps) {
  const columns: TableProps.ColumnDefinition<LiveTailEvent>[] = [
    {
      id: 'timestamp',
      header: 'Timestamp',
      cell: (event) => (
        <span className="lc-logs-event-text">
          {formatEventTimestamp(event.timestamp, timeZone)}
        </span>
      ),
      width: TIMESTAMP_COLUMN_WIDTH,
    },
    { id: 'logGroup', header: 'Log group', cell: (event) => event.logGroupName },
    { id: 'logStream', header: 'Log stream', cell: (event) => event.logStreamName },
    {
      id: 'message',
      header: 'Message',
      cell: (event) => <HighlightedMessage message={event.message} terms={highlightTerms} />,
    },
  ];

  return (
    <Table
      items={events}
      trackBy={(event) => `${event.logGroupName}\n${event.id}`}
      columnDefinitions={columns}
      variant="container"
      contentDensity="compact"
      wrapLines
      resizableColumns
      header={
        <Header variant="h2" counter={`(${events.length})`} description={status}>
          Events
        </Header>
      }
      footer={
        events.length >= MAX_LIVE_TAIL_EVENTS ? (
          <Box color="text-body-secondary" fontSize="body-s">
            Showing the newest {MAX_LIVE_TAIL_EVENTS.toLocaleString('en-US')} events.
          </Box>
        ) : undefined
      }
      ariaLabels={{ tableLabel: 'Live tail events' }}
      empty={<EmptyState title="No events" description={emptyDescription} />}
    />
  );
}
