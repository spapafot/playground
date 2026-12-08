import { describe, expect, it } from 'vitest';
import { metricsQuerySchema, toMetricWindow } from './metrics-query.js';

const HOUR_MS = 3_600_000;
const START = 1_765_000_000_000;

function query(endOffsetMs: number, period: number) {
  return {
    startTime: String(START),
    endTime: String(START + endOffsetMs),
    period: String(period),
  };
}

describe('metricsQuerySchema', () => {
  it('should turn a valid query into a metric window', () => {
    // Act
    const parsed = metricsQuerySchema.parse(query(HOUR_MS, 60));

    // Assert
    expect(toMetricWindow(parsed)).toEqual({
      startTime: new Date(START),
      endTime: new Date(START + HOUR_MS),
      period: 60,
    });
  });

  it.each([
    ['a period below one minute', query(HOUR_MS, 30)],
    ['a period that is not whole minutes', query(HOUR_MS, 90)],
    ['an end before the start', query(-HOUR_MS, 60)],
    ['more than 1440 points per metric', query(25 * HOUR_MS, 60)],
    ['a time that is not a whole number', { ...query(HOUR_MS, 60), startTime: 'yesterday' }],
  ])('should refuse %s', (_case, input) => {
    expect(metricsQuerySchema.safeParse(input).success).toBe(false);
  });
});
