import { describe, expect, it } from 'vitest';

import { planExplorerWidget, readExplorerWidget } from './explorer-widget';

const lambdaMetric = (metricName: string, functionName: string) => ({
  namespace: 'AWS/Lambda',
  metricName,
  dimensions: [{ name: 'FunctionName', value: functionName }],
});
const metrics = [
  lambdaMetric('Invocations', 'orders'),
  lambdaMetric('Invocations', 'payments'),
  lambdaMetric('Errors', 'orders'),
];

function settings(properties: Record<string, unknown>) {
  return readExplorerWidget({
    metrics: [{ metricName: 'Invocations', resourceType: 'AWS::Lambda::Function', stat: 'Sum' }],
    ...properties,
  });
}

function expressions(plan: ReturnType<typeof planExplorerWidget>): string[] {
  return plan.ok
    ? plan.graphs.flatMap((graph) => graph.parts.map((part) => part.query.expression))
    : [];
}

describe('planExplorerWidget', () => {
  it('should draw one line per resource from the metrics with only the resource dimension', () => {
    // Act
    const plan = planExplorerWidget(settings({}), metrics);

    // Assert
    expect(expressions(plan)).toEqual([
      'SELECT SUM(Invocations) FROM SCHEMA("AWS/Lambda", FunctionName) GROUP BY FunctionName',
    ]);
  });

  it('should aggregate with the function across all resources for an aggregation without a key', () => {
    const plan = planExplorerWidget(settings({ aggregateBy: { key: '', func: 'MAX' } }), metrics);

    expect(expressions(plan)).toEqual([
      'SELECT MAX(Invocations) FROM SCHEMA("AWS/Lambda", FunctionName)',
    ]);
  });

  it('should split into one graph per resource and keep only the filtered ones', () => {
    const plan = planExplorerWidget(
      settings({ splitBy: 'FunctionName', labels: [{ key: 'FunctionName', value: 'payments' }] }),
      metrics,
    );

    expect(plan.ok && plan.graphs.map((graph) => graph.title)).toEqual(['FunctionName: payments']);
    expect(expressions(plan)[0]).toContain("WHERE FunctionName = 'payments'");
  });

  it('should draw a line for each of several filtered resources on one graph', () => {
    const plan = planExplorerWidget(
      settings({
        labels: [
          { key: 'FunctionName', value: 'orders' },
          { key: 'FunctionName', value: 'payments' },
        ],
      }),
      metrics,
    );

    expect(plan.ok && plan.graphs).toHaveLength(1);
    expect(expressions(plan)).toHaveLength(2);
  });

  it('should say that tags and resource properties find no metrics', () => {
    const plan = planExplorerWidget(
      settings({
        labels: [{ key: 'Team', value: 'billing' }],
        aggregateBy: { key: 'Runtime', func: 'SUM' },
      }),
      metrics,
    );

    expect(plan).toEqual({
      ok: false,
      message:
        "No metrics match Team, Runtime. The emulator's metrics carry no tags or resource properties, so an explorer widget for Lambda functions can filter, group and split only by FunctionName.",
    });
  });

  it('should refuse resource types and statistics it cannot graph', () => {
    const s3 = readExplorerWidget({
      metrics: [{ metricName: 'BucketSizeBytes', resourceType: 'AWS::S3::Bucket' }],
    });

    expect(planExplorerWidget(s3, metrics).ok).toBe(false);
    expect(
      planExplorerWidget(settings({ aggregateBy: { key: '', func: 'STDDEV' } }), metrics),
    ).toEqual({
      ok: false,
      message:
        "Playground can't graph STDDEV in an explorer widget. Use Average, Sum, Minimum, Maximum or Sample count.",
    });
  });
});
