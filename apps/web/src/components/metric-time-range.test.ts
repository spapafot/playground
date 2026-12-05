import { describe, expect, it } from 'vitest';

import { isMetricTimeRangeId, metricTimeWindow } from './metric-time-range';

describe('metricTimeWindow', () => {
  it('should end now and start one hour earlier with a one minute period for 1h', () => {
    // Arrange
    const now = new Date('2026-11-15T10:00:00.000Z');

    // Act
    const window = metricTimeWindow('1h', now);

    // Assert
    expect(window.startTime.toISOString()).toBe('2026-11-15T09:00:00.000Z');
    expect(window.endTime).toBe(now);
    expect(window.period).toBe(60);
  });

  it('should graph one week by the hour', () => {
    // Arrange
    const now = new Date('2026-11-15T10:00:00.000Z');

    // Act
    const window = metricTimeWindow('1w', now);

    // Assert
    expect(window.startTime.toISOString()).toBe('2026-11-08T10:00:00.000Z');
    expect(window.period).toBe(3600);
  });
});

describe('isMetricTimeRangeId', () => {
  it('should accept the console ranges and reject anything else', () => {
    // Act and Assert
    expect(isMetricTimeRangeId('3d')).toBe(true);
    expect(isMetricTimeRangeId('2h')).toBe(false);
  });
});
