import { describe, expect, it } from 'vitest';

import {
  appendNewEvents,
  highlightParts,
  type LiveTailEvent,
  MAX_LIVE_TAIL_EVENTS,
  nextCursor,
  parseHighlightTerms,
  POLL_OVERLAP_MS,
  validateLiveTailFilters,
} from './live-tail-model';

function createEvent(id: string, timestamp: string, logGroupName = 'orders'): LiveTailEvent {
  return {
    id,
    logGroupName,
    logStreamName: 's1',
    timestamp,
    ingestionTime: timestamp,
    message: id,
  };
}

describe('live tail model', () => {
  it('should add each event once, in timestamp order', () => {
    // Arrange
    const seenIds = new Set<string>();
    const first = appendNewEvents([], [createEvent('b', '2026-12-18T10:00:02Z')], seenIds);

    // Act
    const events = appendNewEvents(
      first,
      [createEvent('b', '2026-12-18T10:00:02Z'), createEvent('a', '2026-12-18T10:00:01Z')],
      seenIds,
    );

    // Assert
    expect(events.map((event) => event.id)).toEqual(['a', 'b']);
  });

  it('should keep only the newest events', () => {
    // Arrange
    const received = Array.from({ length: MAX_LIVE_TAIL_EVENTS + 2 }, (_value, index) =>
      createEvent(`e${index}`, new Date(Date.UTC(2026, 11, 18, 10, 0, index)).toISOString()),
    );

    // Act
    const events = appendNewEvents([], received, new Set());

    // Assert
    expect(events).toHaveLength(MAX_LIVE_TAIL_EVENTS);
    expect(events[0]?.id).toBe('e2');
  });

  it('should move the cursor to just before the newest event, never back', () => {
    // Arrange
    const newest = Date.parse('2026-12-18T10:00:30Z');

    // Act
    const moved = nextCursor(0, [createEvent('a', '2026-12-18T10:00:30Z')]);
    const kept = nextCursor(newest, []);

    // Assert
    expect(moved).toBe(newest - POLL_OVERLAP_MS);
    expect(kept).toBe(newest);
  });

  it('should highlight terms without case', () => {
    // Act
    const parts = highlightParts('GET /orders failed: Timeout', ['timeout', 'GET']);

    // Assert
    expect(parts).toEqual([
      { text: 'GET', isHighlighted: true },
      { text: ' /orders failed: ', isHighlighted: false },
      { text: 'Timeout', isHighlighted: true },
    ]);
  });

  it('should take up to five distinct highlight terms', () => {
    expect(parseHighlightTerms(' a, b,, a, c, d, e, f ')).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('should ask for between one and ten log groups', () => {
    const filters = { logStreamNames: [], filterPattern: '' };
    expect(validateLiveTailFilters({ ...filters, logGroupNames: [] })).toBe(
      'Choose at least one log group.',
    );
    expect(
      validateLiveTailFilters({ ...filters, logGroupNames: Array.from({ length: 11 }, String) }),
    ).toBe('Choose up to 10 log groups.');
  });
});
