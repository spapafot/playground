import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import type { MetricSeries } from '../../shared/metric-data.js';
import {
  createEcsLiveFixture,
  send,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';

const HOUR_MS = 3_600_000;
// Metrics come once a minute
const METRICS_TIMEOUT_MS = 130_000;
const METRICS_TEST_TIMEOUT_MS = 150_000;
const SERVICE_NAME = 'lc-ecs-metrics-svc';

const withInsights = createEcsLiveFixture('metrics-on');
const withoutInsights = createEcsLiveFixture('metrics-off');

async function readMetrics(resourcePath: string): Promise<Map<string, number>> {
  const endTime = Date.now();
  const { metrics } = await sendOk<{ metrics: MetricSeries[] }>(
    `${resourcePath}/metrics?startTime=${endTime - HOUR_MS}&endTime=${endTime}&period=60`,
  );
  return new Map(metrics.map(({ id, points }) => [id, points.length]));
}

describeLive('ECS metrics (live)', () => {
  beforeAll(async () => {
    const network = await withInsights.network();
    await withInsights.createCluster({ containerInsights: 'enabled' });
    await withoutInsights.createCluster();
    for (const fixture of [withInsights, withoutInsights]) {
      await sendOk(`${fixture.clusterPath}/services`, 'POST', {
        serviceName: SERVICE_NAME,
        taskDefinition: await fixture.register({}),
        desiredCount: 1,
        deployment: {
          minimumHealthyPercent: 100,
          maximumPercent: 200,
          circuitBreaker: { enable: false, rollback: false },
        },
        network,
        tags: {},
      });
    }
  }, SLOW_TEST_TIMEOUT_MS);

  afterAll(async () => {
    await withInsights.cleanUp();
    // Container Insights writes to a log group of its own, which outlives the cluster
    const logGroupName = `/aws/ecs/containerinsights/${withInsights.clusterName}/performance`;
    await send(`/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, 'DELETE');
    await withoutInsights.cleanUp();
  }, SLOW_TEST_TIMEOUT_MS);

  it(
    'should graph a cluster and its service with Container Insights on',
    async () => {
      // Act
      const cluster = await waitUntil(
        () => readMetrics(withInsights.clusterPath),
        // The counts start at once, the usage once a task runs
        (metrics) => (metrics.get('cpuUtilized') ?? 0) > 0,
        METRICS_TIMEOUT_MS,
      );
      const service = await waitUntil(
        () => readMetrics(`${withInsights.clusterPath}/services/${SERVICE_NAME}`),
        (metrics) => (metrics.get('networkRxBytes') ?? 0) > 0,
        METRICS_TIMEOUT_MS,
      );

      // Assert
      for (const id of ['cpuUtilized', 'cpuReserved', 'memoryUtilized', 'serviceCount']) {
        expect(cluster.get(id), id).toBeGreaterThan(0);
      }
      for (const id of ['memoryUtilization', 'runningTaskCount', 'networkRxBytes']) {
        expect(service.get(id), id).toBeGreaterThan(0);
      }
    },
    METRICS_TEST_TIMEOUT_MS,
  );

  it(
    "should graph only the service's own metrics with Container Insights off",
    async () => {
      // Act
      const service = await waitUntil(
        () => readMetrics(`${withoutInsights.clusterPath}/services/${SERVICE_NAME}`),
        (metrics) => (metrics.get('cpuUtilization') ?? 0) > 0,
        METRICS_TIMEOUT_MS,
      );
      const cluster = await readMetrics(withoutInsights.clusterPath);

      // Assert
      expect(service.get('cpuUtilization')).toBeGreaterThan(0);
      expect(service.get('runningTaskCount')).toBe(0);
      expect([...cluster.values()].every((count) => count === 0)).toBe(true);
    },
    METRICS_TEST_TIMEOUT_MS,
  );
});
