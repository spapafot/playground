import type { FilteredLogEvent, LogEvent, TimeRange } from '../logs-types';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

export interface RelativeRangeOption {
  id: string;
  label: string;
  /** What the console reads out, for example "30m (30 Minutes)". */
  description: string;
  durationMs: number;
}

/** The console's quick ranges next to "Clear"; each one ends now. */
export const RELATIVE_RANGES: ReadonlyArray<RelativeRangeOption> = [
  { id: '1m', label: '1m', description: '1 Minute', durationMs: MS_PER_MINUTE },
  { id: '30m', label: '30m', description: '30 Minutes', durationMs: 30 * MS_PER_MINUTE },
  { id: '1h', label: '1h', description: '1 Hour', durationMs: MS_PER_HOUR },
  { id: '12h', label: '12h', description: '12 Hours', durationMs: 12 * MS_PER_HOUR },
];

export const CLEAR_RANGE_ID = 'clear';

/** The start of a quick range at the given moment; no range reads every event. */
export function toTimeRange(rangeId: string | null, now: number = Date.now()): TimeRange {
  const range = RELATIVE_RANGES.find((candidate) => candidate.id === rangeId);
  return range ? { startTime: now - range.durationMs } : {};
}

export interface KeyedLogEvent {
  key: string;
  event: LogEvent | FilteredLogEvent;
}

const MESSAGE_KEY_LENGTH = 40;

function isFilteredEvent(event: LogEvent | FilteredLogEvent): event is FilteredLogEvent {
  return 'id' in event;
}

/**
 * GetLogEvents gives events no id, so the key comes from the timestamp and message, with a
 * counter for repeats, so loading older pages in front changes only the keys of exact repeats.
 */
export function keyLogEvents(events: ReadonlyArray<LogEvent | FilteredLogEvent>): KeyedLogEvent[] {
  const seenCounts = new Map<string, number>();
  return events.map((event) => {
    if (isFilteredEvent(event)) {
      return { key: event.id, event };
    }
    const base = `${event.timestamp}|${event.message.slice(0, MESSAGE_KEY_LENGTH)}`;
    const count = seenCounts.get(base) ?? 0;
    seenCounts.set(base, count + 1);
    return { key: count === 0 ? base : `${base}#${count}`, event };
  });
}

export function formatEventsLoaded(count: number): string {
  return `${count} event${count === 1 ? '' : 's'} loaded`;
}

/** The console's "Display" choices; they only change how the page shows the events. */
export interface EventsDisplay {
  view: 'columns' | 'text';
  wrapLines: boolean;
}

export const DEFAULT_EVENTS_DISPLAY: EventsDisplay = { view: 'columns', wrapLines: false };

/** Epoch milliseconds of a custom ("Custom" time range) window; both ends are set. */
export interface AbsoluteRange {
  startTime: number;
  endTime: number;
}
