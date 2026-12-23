import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, withApiErrors } from '../ecs-test-context.js';
import { createEcsMetricsRoutes } from './routes.js';

const cloudWatchMock = mockClient(CloudWatchClient);
const routes = withApiErrors(createEcsMetricsRoutes(createTestEcsContext()));

const END_TIME = Date.parse('2026-12-08T11:00:00.000Z');
const HOUR_MS = 3_600_000;
const WINDOW = `startTime=${END_TIME - HOUR_MS}&endTime=${END_TIME}&period=60`;

interface SentQuery {
  namespace: string | undefined;
  dimensions: (string | undefined)[];
}

function sentQueries(): SentQuery[] {
  return cloudWatchMock.commandCalls(GetMetricDataCommand).map((call) => {
    const metric = call.args[0].input.MetricDataQueries?.[0]?.MetricStat?.Metric;
    return {
      namespace: metric?.Namespace,
      dimensions: (metric?.Dimensions ?? []).map(({ Name, Value }) => `${Name}=${Value}`),
    };
  });
}

describe('ECS metrics routes', () => {
  beforeEach(() => {
    cloudWatchMock.reset();
    cloudWatchMock.on(GetMetricDataCommand).resolves({ MetricDataResults: [] });
  });

  it("should read a cluster's Container Insights metrics", async () => {
    // Arrange
    cloudWatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [{ Id: 'taskCount', Timestamps: [new Date(END_TIME)], Values: [2] }],
    });

    // Act
    const { status, body } = await callRoute(routes, `/clusters/dev/metrics?${WINDOW}`);

    // Assert
    expect(status).toBe(200);
    expect(sentQueries()).toEqual([
      { namespace: 'ECS/ContainerInsights', dimensions: ['ClusterName=dev'] },
    ]);
    expect(body?.metrics).toContainEqual({
      id: 'taskCount',
      label: 'Tasks',
      points: [{ timestamp: '2026-12-08T11:00:00.000Z', value: 2 }],
    });
  });

  it("should read a service's own metrics and those of Container Insights", async () => {
    // Act
    const { body } = await callRoute(routes, `/clusters/dev/services/api/metrics?${WINDOW}`);

    // Assert
    const dimensions = ['ClusterName=dev', 'ServiceName=api'];
    expect(sentQueries()).toEqual([
      { namespace: 'AWS/ECS', dimensions },
      { namespace: 'ECS/ContainerInsights', dimensions },
    ]);
    const ids = (body?.metrics as { id: string }[]).map((metric) => metric.id);
    expect(ids).toEqual(
      expect.arrayContaining(['cpuUtilization', 'memoryUtilization', 'desiredTaskCount']),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('should refuse a window that ends before it starts', async () => {
    const { status } = await callRoute(
      routes,
      `/clusters/dev/metrics?startTime=${END_TIME}&endTime=${END_TIME - 1}&period=60`,
    );

    expect(status).toBe(400);
  });
});
