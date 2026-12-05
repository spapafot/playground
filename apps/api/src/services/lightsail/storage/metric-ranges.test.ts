import { describe, expect, it } from 'vitest';
import { metricWindow } from './metric-ranges.js';

describe('metricWindow', () => {
  it.each([
    ['1h', 3_600_000, 60],
    ['12h', 43_200_000, 300],
    ['3d', 259_200_000, 900],
    ['1w', 604_800_000, 3600],
  ] as const)('should cover %s ending now with the console period', (range, durationMs, period) => {
    // Arrange
    const now = new Date('2026-11-21T14:00:00.000Z');

    // Act
    const window = metricWindow(range, now);

    // Assert
    expect(window).toEqual({
      startTime: new Date(now.getTime() - durationMs),
      endTime: now,
      period,
    });
  });
});
