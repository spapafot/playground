import { describe, expect, it } from 'vitest';

import {
  describeGraphTimeRange,
  graphTimeWindow,
  periodForDuration,
  relativeRange,
} from './graph-time-range';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

describe('graph time range', () => {
  it('should end a relative range at the given time', () => {
    // Arrange
    const now = new Date('2026-12-18T10:00:00.000Z');

    // Act
    const window = graphTimeWindow(relativeRange('3h'), now);

    // Assert
    expect(window).toEqual({
      startTime: new Date('2026-12-18T07:00:00.000Z'),
      endTime: now,
      period: 60,
    });
  });

  it('should graph a custom range with a period that keeps the points few', () => {
    // Arrange
    const range = {
      kind: 'absolute' as const,
      startTime: '2026-12-01T00:00:00.000Z',
      endTime: '2026-12-15T00:00:00.000Z',
    };

    // Act
    const window = graphTimeWindow(range);

    // Assert
    expect(window.startTime.toISOString()).toBe(range.startTime);
    expect(window.endTime.toISOString()).toBe(range.endTime);
    expect(window.period).toBe(900);
  });

  it.each([
    [HOUR_MS, 60],
    [DAY_MS, 60],
    [2 * DAY_MS, 300],
    [30 * DAY_MS, 3600],
    [300 * DAY_MS, 21_600],
    [10 * 365 * DAY_MS, 86_400],
  ])('should pick a period for a range of %i ms', (durationMs, period) => {
    expect(periodForDuration(durationMs)).toBe(period);
  });

  it('should describe relative and custom ranges', () => {
    expect(describeGraphTimeRange(relativeRange('1w'))).toBe('1w');
    expect(
      describeGraphTimeRange({
        kind: 'absolute',
        startTime: '2026-12-01T08:30:00.000Z',
        endTime: '2026-12-01T10:00:00.000Z',
      }),
    ).toBe('2026-12-01 08:30 to 2026-12-01 10:00 (UTC)');
  });
});
