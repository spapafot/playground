import { toAsciiTable, toCsv } from '../logs-export';
import { formatEventTimestamp, type TimeZoneMode } from '../logs-format';
import type { FilteredLogEvent, LogEvent } from '../logs-types';

export type EventsExportFormat = 'csv' | 'ascii';

function streamNameOf(event: LogEvent | FilteredLogEvent): string | null {
  return 'logStreamName' in event ? event.logStreamName : null;
}

function exportColumns(events: ReadonlyArray<LogEvent | FilteredLogEvent>): string[] {
  const hasStreams = events.some((event) => streamNameOf(event) !== null);
  return hasStreams ? ['Timestamp', 'Message', 'Log stream name'] : ['Timestamp', 'Message'];
}

/** The loaded events as the console's "Download search results" files, in the page's time zone. */
export function exportEvents(
  events: ReadonlyArray<LogEvent | FilteredLogEvent>,
  format: EventsExportFormat,
  timeZone: TimeZoneMode,
): string {
  const headers = exportColumns(events);
  const rows = events.map((event) => {
    const row = [formatEventTimestamp(event.timestamp, timeZone), event.message];
    return headers.length > 2 ? [...row, streamNameOf(event) ?? ''] : row;
  });
  return format === 'csv' ? toCsv(headers, rows) : toAsciiTable(headers, rows);
}
