import { describe, expect, it } from 'vitest';

import {
  automaticDashboardBody,
  automaticDashboards,
  chooseDimensionKeys,
  searchExpression,
} from './automatic-dashboards';

function metric(namespace: string, metricName: string, ...dimensionNames: string[]) {
  return {
    namespace,
    metricName,
    dimensions: dimensionNames.map((name) => ({ name, value: `${name}-value` })),
  };
}

describe('automatic dashboards', () => {
  it('should list each namespace with metrics, AWS namespaces first', () => {
    const metrics = [
      metric('Custom', 'Load'),
      metric('AWS/SQS', 'NumberOfMessagesSent', 'QueueName'),
      metric('AWS/Lambda', 'Errors', 'FunctionName'),
      metric('AWS/Lambda', 'Errors'),
    ];

    expect(automaticDashboards(metrics)).toEqual([
      { namespace: 'AWS/Lambda', metricCount: 2 },
      { namespace: 'AWS/SQS', metricCount: 1 },
      { namespace: 'Custom', metricCount: 1 },
    ]);
  });

  it('should graph by the dimension set with the most metrics, per resource before totals', () => {
    expect(
      chooseDimensionKeys([
        metric('AWS/Lambda', 'Invocations'),
        metric('AWS/Lambda', 'Invocations', 'FunctionName'),
        metric('AWS/Lambda', 'Invocations', 'Resource', 'FunctionName'),
      ]),
    ).toEqual(['FunctionName']);
    expect(chooseDimensionKeys([metric('AWS/Events', 'PutEventsEntriesCount')])).toEqual([]);
  });

  it('should quote the namespace, dimensions and metric name of a SEARCH expression', () => {
    expect(searchExpression('AWS/Lambda', ['FunctionName'], 'Invocations', 'Sum')).toBe(
      `SEARCH('{"AWS/Lambda","FunctionName"} MetricName="Invocations"', 'Sum', 300)`,
    );
  });

  it("should put the service's main graphs first, then one graph per other metric", () => {
    // Arrange
    const metrics = [
      metric('AWS/Lambda', 'UnreservedConcurrentExecutions'),
      metric('AWS/Lambda', 'Errors', 'FunctionName'),
      metric('AWS/Lambda', 'Invocations', 'FunctionName'),
      metric('AWS/SQS', 'NumberOfMessagesSent', 'QueueName'),
    ];

    // Act
    const { widgets } = automaticDashboardBody('AWS/Lambda', metrics);

    // Assert
    expect(widgets).toEqual([
      expect.objectContaining({
        x: 0,
        y: 0,
        width: 8,
        height: 6,
        properties: expect.objectContaining({ title: 'Invocations: Sum' }) as unknown,
      }),
      expect.objectContaining({
        x: 8,
        properties: expect.objectContaining({
          title: 'Errors: Sum',
          metrics: [
            [
              {
                expression: `SEARCH('{"AWS/Lambda","FunctionName"} MetricName="Errors"', 'Sum', 300)`,
                id: 'e1',
              },
            ],
          ],
        }) as unknown,
      }),
      expect.objectContaining({
        x: 16,
        properties: expect.objectContaining({
          title: 'UnreservedConcurrentExecutions: Average',
        }) as unknown,
      }),
    ]);
  });
});
