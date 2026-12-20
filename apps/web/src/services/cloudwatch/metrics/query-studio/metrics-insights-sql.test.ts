import { describe, expect, it } from 'vitest';

import {
  buildInsightsSql,
  createInsightsQuery,
  quoteIdentifier,
  validateInsightsQuery,
} from './metrics-insights-sql';

describe('Metrics Insights SQL', () => {
  it('should write every clause of the builder', () => {
    // Arrange
    const query = {
      ...createInsightsQuery(),
      namespace: 'AWS/Lambda',
      metricName: 'Duration',
      statistic: 'MAX' as const,
      filters: [
        { key: 'FunctionName', operator: '!=' as const, value: "o'rders" },
        { key: '', operator: '=' as const, value: 'ignored' },
      ],
      groupBy: ['FunctionName', 'Api Name'],
      orderBy: { statistic: 'MAX' as const, direction: 'DESC' as const },
      limit: '10',
    };

    // Act
    const sql = buildInsightsSql(query);

    // Assert
    expect(sql).toBe(
      `SELECT MAX(Duration) FROM "AWS/Lambda" WHERE FunctionName != 'o''rders' ` +
        `GROUP BY FunctionName, "Api Name" ORDER BY MAX() DESC LIMIT 10`,
    );
  });

  it('should quote names that are not plain identifiers', () => {
    expect(quoteIdentifier('Req.Count')).toBe('"Req.Count"');
    expect(quoteIdentifier('say "hi"')).toBe('"say ""hi"""');
    expect(quoteIdentifier('CPUUtilization')).toBe('CPUUtilization');
  });

  it('should ask for the namespace, the metric and a limit in range', () => {
    // Act
    const errors = validateInsightsQuery({ ...createInsightsQuery(), limit: '501' });

    // Assert
    expect(errors).toEqual({
      namespace: 'Choose a namespace.',
      metricName: 'Choose a metric.',
      limit: 'Enter a whole number from 1 to 500.',
    });
  });
});
