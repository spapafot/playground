import { describe, expect, it } from 'vitest';

import { createFilteredEvent, createLogEvent } from '../logs-test-data';
import { formatEventsLoaded, keyLogEvents, toTimeRange } from './log-events-model';

describe('toTimeRange', () => {
  it('should start a quick range its duration before now and leave the end open', () => {
    expect(toTimeRange('30m', 1_800_000_000)).toEqual({ startTime: 1_798_200_000 });
  });

  it('should read every event when no range is chosen', () => {
    expect(toTimeRange(null)).toEqual({});
  });
});

describe('keyLogEvents', () => {
  it('should give repeated events of the same moment distinct keys', () => {
    // Arrange
    const event = createLogEvent('2026-11-14T10:00:00.000Z', 'health check ok');

    // Act
    const keys = keyLogEvents([event, event]).map((keyed) => keyed.key);

    // Assert
    expect(new Set(keys).size).toBe(2);
  });

  it('should key search results by their event ID', () => {
    const event = createFilteredEvent('event-1', 'stream', '2026-11-14T10:00:00.000Z', 'hello');

    expect(keyLogEvents([event])[0]?.key).toBe('event-1');
  });
});

describe('formatEventsLoaded', () => {
  it('should count the loaded events as the console does', () => {
    expect(formatEventsLoaded(15)).toBe('15 events loaded');
    expect(formatEventsLoaded(1)).toBe('1 event loaded');
  });
});
