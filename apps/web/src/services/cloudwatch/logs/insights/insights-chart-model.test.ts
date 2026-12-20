import { describe, expect, it } from 'vitest';

import { statsGroupFields, toQueryChart } from './insights-chart-model';
import type { QueryResult } from './insights-types';

function createResult(fields: string[], records: Record<string, string>[]): QueryResult {
  return { id: 'query-1', status: 'Complete', fields, records, statistics: null };
}

describe('insights chart model', () => {
  it('should read the group fields of the last stats command with their aliases', () => {
    // Act
    const groups = statsGroupFields('fields @message | stats count(*) as c by bin(5m) as t, level');

    // Assert
    expect(groups).toEqual([
      { name: 't', isBin: true },
      { name: 'level', isBin: false },
    ]);
    expect(statsGroupFields('fields @message | limit 5')).toBeNull();
  });

  it('should draw one line per group over time for stats by bin', () => {
    // Arrange
    const result = createResult(
      ['bin(5m)', 'level', 'c'],
      [
        { 'bin(5m)': '2026-12-18 10:05:00.000', level: 'ERROR', c: '2' },
        { 'bin(5m)': '2026-12-18 10:00:00.000', level: 'ERROR', c: '1' },
        { 'bin(5m)': '2026-12-18 10:00:00.000', c: '4' },
      ],
    );

    // Act
    const chart = toQueryChart('stats count(*) as c by bin(5m), level', result);

    // Assert
    expect(chart).toEqual({
      kind: 'line',
      series: [
        {
          id: 'ERROR',
          label: 'ERROR',
          points: [
            { timestamp: '2026-12-18T10:00:00.000Z', value: 1 },
            { timestamp: '2026-12-18T10:05:00.000Z', value: 2 },
          ],
        },
        { id: '-', label: '-', points: [{ timestamp: '2026-12-18T10:00:00.000Z', value: 4 }] },
      ],
    });
  });

  it('should draw bars per group and one series per aggregate', () => {
    // Arrange
    const result = createResult(
      ['level', 'c', 'max(latency)'],
      [
        { level: 'ERROR', c: '3', 'max(latency)': '40' },
        { level: 'INFO', c: '2', 'max(latency)': '' },
      ],
    );

    // Act
    const chart = toQueryChart('stats count(*) as c, max(latency) by level', result);

    // Assert
    expect(chart).toEqual({
      kind: 'bar',
      categories: ['ERROR', 'INFO'],
      series: [
        { title: 'c', values: [3, 2] },
        { title: 'max(latency)', values: [40, null] },
      ],
      hiddenGroups: 0,
    });
  });

  it('should have no chart for a query without stats', () => {
    // Arrange
    const result = createResult(['@message'], [{ '@message': 'a' }]);

    // Act
    const chart = toQueryChart('fields @message', result);

    // Assert
    expect(chart).toBeNull();
  });
});
