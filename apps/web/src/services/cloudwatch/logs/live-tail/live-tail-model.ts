import type { FilteredLogEvent } from '../logs-types';

/** StartLiveTail takes up to 10 log groups; Playground keeps the same limit. */
export const MAX_LIVE_TAIL_LOG_GROUPS = 10;
export const MAX_HIGHLIGHT_TERMS = 5;
/** The newest events kept on the page; older ones drop off the top. */
export const MAX_LIVE_TAIL_EVENTS = 1000;
/** Events read per FilterLogEvents call. */
export const LIVE_TAIL_PAGE_SIZE = 1000;
/** How often the page asks for new events. */
export const LIVE_TAIL_POLL_INTERVAL_MS = 2000;
/** Events stamped shortly before Start still show, as a writer's clock may lag. */
export const SESSION_START_SLACK_MS = 5000;
/**
 * Each poll reads again from a little before the newest event it has seen, so events that
 * arrive late with an older timestamp still show. The event IDs keep them from showing twice.
 */
export const POLL_OVERLAP_MS = 10_000;

export interface LiveTailEvent extends FilteredLogEvent {
  logGroupName: string;
}

export interface LiveTailFilters {
  logGroupNames: string[];
  /** Only with a single log group, as FilterLogEvents requires. */
  logStreamNames: string[];
  filterPattern: string;
}

/** Why the filters cannot start a session, or null. */
export function validateLiveTailFilters(filters: LiveTailFilters): string | null {
  if (filters.logGroupNames.length === 0) return 'Choose at least one log group.';
  if (filters.logGroupNames.length > MAX_LIVE_TAIL_LOG_GROUPS) {
    return `Choose up to ${MAX_LIVE_TAIL_LOG_GROUPS} log groups.`;
  }
  return null;
}

/** Up to five highlight terms, separated by commas. */
export function parseHighlightTerms(text: string): string[] {
  const terms = text
    .split(',')
    .map((term) => term.trim())
    .filter((term) => term.length > 0);
  return [...new Set(terms)].slice(0, MAX_HIGHLIGHT_TERMS);
}

export interface TextPart {
  text: string;
  isHighlighted: boolean;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The message cut into plain and highlighted parts; terms match without case. */
export function highlightParts(message: string, terms: readonly string[]): TextPart[] {
  if (terms.length === 0) return [{ text: message, isHighlighted: false }];
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
  return message
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      isHighlighted: terms.some((term) => term.toLowerCase() === part.toLowerCase()),
    }));
}

/**
 * Adds the events not seen yet, in timestamp order, and keeps the newest MAX_LIVE_TAIL_EVENTS.
 * `seenIds` is updated in place.
 */
export function appendNewEvents(
  current: readonly LiveTailEvent[],
  received: readonly LiveTailEvent[],
  seenIds: Set<string>,
): LiveTailEvent[] {
  const fresh = received.filter((event) => {
    const key = `${event.logGroupName}\n${event.id}`;
    if (seenIds.has(key)) return false;
    seenIds.add(key);
    return true;
  });
  if (fresh.length === 0) return [...current];
  const merged = [...current, ...fresh].sort((first, second) =>
    first.timestamp.localeCompare(second.timestamp),
  );
  return merged.slice(-MAX_LIVE_TAIL_EVENTS);
}

/** Where the next poll of a log group starts: just before its newest event, never earlier. */
export function nextCursor(cursor: number, events: readonly FilteredLogEvent[]): number {
  const newest = Math.max(...events.map((event) => Date.parse(event.timestamp)));
  return Number.isFinite(newest) ? Math.max(cursor, newest - POLL_OVERLAP_MS) : cursor;
}
