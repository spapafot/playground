import { describe, expect, it } from 'vitest';

import { readMetricWidget, toMetricQueries, wholeRangePeriod } from './metric-widget';

describe('toMetricQueries', () => {
  it('should send metric rows with ids and labels and expression rows as expressions', () => {
    // Arrange
    const settings = readMetricWidget({
      period: 300,
      metrics: [
        [{ expression: 'SELECT AVG(Duration) FROM SCHEMA("AWS/Lambda", FunctionName)' }],
        ['AWS/Lambda', 'Errors', 'FunctionName', 'a', { visible: false }],
        ['.', '.', '.', 'b'],
        [{ expression: 'm1 + m2', id: 'total', label: 'Total' }],
      ],
    });

    // Act
    const queries = toMetricQueries(settings);

    // Assert
    expect(queries).toEqual([
      {
        id: 'e1',
        expression: 'SELECT AVG(Duration) FROM SCHEMA("AWS/Lambda", FunctionName)',
        label: undefined,
        returnData: true,
        period: 300,
      },
      expect.objectContaining({ id: 'm1', label: 'Errors (a)', returnData: false, period: 300 }),
      expect.objectContaining({ id: 'm2', label: 'Errors (b)', returnData: true }),
      { id: 'total', expression: 'm1 + m2', label: 'Total', returnData: true, period: undefined },
    ]);
  });

  it('should give metrics and Metrics Insights queries the whole range as their period', () => {
    // Arrange
    const settings = readMetricWidget({
      metrics: [['A', 'B'], [{ expression: 'SELECT SUM(B) FROM A', period: 60 }]],
    });

    // Act
    const queries = toMetricQueries(settings, 10_800);

    // Assert
    expect(queries.map((query) => query.period)).toEqual([10_800, 10_800]);
  });

  it('should skip ids that rows name themselves when naming the others', () => {
    const settings = readMetricWidget({
      metrics: [
        ['A', 'B'],
        ['A', 'C', { id: 'm1' }],
      ],
    });

    expect(settings.rows.map((row) => row.id)).toEqual(['m2', 'm1']);
  });
});

describe('wholeRangePeriod', () => {
  it('should round a range up to whole minutes', () => {
    const start = new Date('2026-12-18T10:00:00.000Z');
    const end = new Date('2026-12-18T13:00:30.000Z');

    expect(wholeRangePeriod(start, end)).toBe(10_860);
  });
});
