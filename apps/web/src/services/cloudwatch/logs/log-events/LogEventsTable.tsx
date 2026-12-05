import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState, type ReactNode } from 'react';

import { JsonBlock } from '../../../../components/JsonBlock';
import { RouterLink } from '../../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { formatEventTimestamp, formatMessageForDisplay, type TimeZoneMode } from '../logs-format';
import type { FilteredLogEvent, LogEvent } from '../logs-types';
import { formatEventsLoaded, keyLogEvents, type KeyedLogEvent } from './log-events-model';

/** A table row: a log event, or one of the notices above and below the events. */
type EventRow =
  | { kind: 'event'; key: string; event: LogEvent | FilteredLogEvent }
  | { kind: 'notice'; key: string; content: ReactNode };

const TOGGLE_COLUMN_WIDTH = 52;
const TIMESTAMP_COLUMN_WIDTH = 260;
const STREAM_COLUMN_WIDTH = 320;

interface LogEventsTableProps {
  logGroupName: string;
  events: ReadonlyArray<LogEvent | FilteredLogEvent>;
  timeZone: TimeZoneMode;
  /** Adds the "Log stream name" column, for events from several streams. */
  showStreamColumn?: boolean;
  /** The first row, for example "No older events at this moment. Retry". */
  topNotice?: ReactNode;
  /** The last row, for example "Load more.". */
  bottomNotice?: ReactNode;
  isLoading: boolean;
  header: ReactNode;
  filter: ReactNode;
  empty: ReactNode;
}

function streamNameOf(event: LogEvent | FilteredLogEvent): string | null {
  return 'logStreamName' in event ? event.logStreamName : null;
}

function toRows(
  keyedEvents: KeyedLogEvent[],
  topNotice: ReactNode,
  bottomNotice: ReactNode,
): EventRow[] {
  const eventRows: EventRow[] = keyedEvents.map(({ key, event }) => ({
    kind: 'event',
    key,
    event,
  }));
  return [
    ...(topNotice ? [{ kind: 'notice', key: 'notice-top', content: topNotice } as const] : []),
    ...eventRows,
    ...(bottomNotice
      ? [{ kind: 'notice', key: 'notice-bottom', content: bottomNotice } as const]
      : []),
  ];
}

function EventMessage({ message, isExpanded }: { message: string; isExpanded: boolean }) {
  return (
    <>
      <span className="lc-logs-event-text lc-logs-event-message">{message}</span>
      {isExpanded && (
        <div className="lc-logs-event-detail">
          <JsonBlock text={formatMessageForDisplay(message)} label="Log event" showCopyButton />
        </div>
      )}
    </>
  );
}

/**
 * The console's log events table: one line per event in monospace, a toggle per row that
 * shows the whole message (pretty-printed when it is JSON), and an "Expand all rows" toggle.
 */
export function LogEventsTable({
  logGroupName,
  events,
  timeZone,
  showStreamColumn = false,
  topNotice,
  bottomNotice,
  isLoading,
  header,
  filter,
  empty,
}: LogEventsTableProps) {
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(new Set());
  const keyedEvents = keyLogEvents(events);
  const isEveryRowExpanded =
    keyedEvents.length > 0 && keyedEvents.every(({ key }) => expandedKeys.has(key));

  function toggleRow(key: string): void {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function toggleAllRows(): void {
    setExpandedKeys(isEveryRowExpanded ? new Set() : new Set(keyedEvents.map(({ key }) => key)));
  }

  const columns: TableProps.ColumnDefinition<EventRow>[] = [
    {
      id: 'toggle',
      header: (
        <Button
          variant="icon"
          iconName={isEveryRowExpanded ? 'caret-down-filled' : 'caret-right-filled'}
          ariaLabel={isEveryRowExpanded ? 'Collapse all rows' : 'Expand all rows'}
          ariaExpanded={isEveryRowExpanded}
          disabled={keyedEvents.length === 0}
          onClick={toggleAllRows}
        />
      ),
      cell: (row) =>
        row.kind === 'event' ? (
          <Button
            variant="icon"
            iconName={expandedKeys.has(row.key) ? 'caret-down-filled' : 'caret-right-filled'}
            ariaLabel={
              expandedKeys.has(row.key) ? 'Collapse this log event' : 'Expand this log event'
            }
            ariaExpanded={expandedKeys.has(row.key)}
            onClick={() => toggleRow(row.key)}
          />
        ) : null,
      width: TOGGLE_COLUMN_WIDTH,
      minWidth: TOGGLE_COLUMN_WIDTH,
      verticalAlign: 'top',
    },
    {
      id: 'timestamp',
      header: 'Timestamp',
      cell: (row) =>
        row.kind === 'event' ? (
          <span className="lc-logs-event-text">
            {formatEventTimestamp(row.event.timestamp, timeZone)}
          </span>
        ) : null,
      width: TIMESTAMP_COLUMN_WIDTH,
      verticalAlign: 'top',
    },
    {
      id: 'message',
      header: 'Message',
      cell: (row) =>
        row.kind === 'event' ? (
          <EventMessage message={row.event.message} isExpanded={expandedKeys.has(row.key)} />
        ) : (
          row.content
        ),
      verticalAlign: 'top',
    },
  ];

  if (showStreamColumn) {
    columns.push({
      id: 'logStreamName',
      header: 'Log stream name',
      cell: (row) => {
        const streamName = row.kind === 'event' ? streamNameOf(row.event) : null;
        return streamName ? (
          <RouterLink href={cloudwatchPaths.logStream(logGroupName, streamName)}>
            {streamName}
          </RouterLink>
        ) : null;
      },
      width: STREAM_COLUMN_WIDTH,
      verticalAlign: 'top',
    });
  }

  const rows = toRows(keyedEvents, topNotice, bottomNotice);

  return (
    <Table
      items={rows}
      trackBy="key"
      columnDefinitions={columns}
      variant="full-page"
      contentDensity="compact"
      stripedRows
      resizableColumns
      loading={isLoading}
      loadingText="Loading log events"
      header={header}
      filter={filter}
      empty={empty}
      footer={
        isLoading ? undefined : (
          <Box color="text-body-secondary">{formatEventsLoaded(keyedEvents.length)}</Box>
        )
      }
      ariaLabels={{ tableLabel: 'Log events' }}
    />
  );
}
