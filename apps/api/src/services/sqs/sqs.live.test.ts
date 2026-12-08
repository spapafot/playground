import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { MetricSeries } from '../cloudwatch/metrics/metrics-service.js';

const NAME_PREFIX = 'lc-lw-a-sqs-live';
const LIVE_TEST_TIMEOUT_MS = 60_000;
const METRICS_DEADLINE_MS = 30_000;
const METRICS_POLL_INTERVAL_MS = 500;
const METRICS_PERIOD_SECONDS = 60;
const METRICS_WINDOW_MS = 3_600_000;
const MS_PER_SECOND = 1000;
const HTTP_CREATED = 201;

const app = liveApp();
const createdQueues: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function metricsQuery(): string {
  // The end lies a period ahead so the current, still open minute is included
  const endTime = Date.now() + METRICS_PERIOD_SECONDS * MS_PER_SECOND;
  const startTime = endTime - METRICS_WINDOW_MS;
  return `startTime=${startTime}&endTime=${endTime}&period=${METRICS_PERIOD_SECONDS}`;
}

function metricTotal(metrics: MetricSeries[], id: string): number {
  const points = metrics.find((metric) => metric.id === id)?.points ?? [];
  return points.reduce((sum, point) => sum + point.value, 0);
}

/** Polls the metrics route until NumberOfMessagesSent adds up to `count` or time runs out. */
async function waitForSentMetric(queueName: string, count: number): Promise<MetricSeries[]> {
  const deadline = Date.now() + METRICS_DEADLINE_MS;
  let metrics: MetricSeries[] = [];
  while (Date.now() < deadline) {
    const response = await app.request(`/api/sqs/queues/${queueName}/metrics?${metricsQuery()}`);
    expect(response.status, await response.clone().text()).toBe(200);
    metrics = ((await response.json()) as { metrics: MetricSeries[] }).metrics;
    if (metricTotal(metrics, 'messagesSent') >= count) break;
    await new Promise((resolve) => setTimeout(resolve, METRICS_POLL_INTERVAL_MS));
  }
  return metrics;
}

afterAll(async () => {
  for (const queueName of createdQueues) {
    await app.request(`/api/sqs/queues/${queueName}`, { method: 'DELETE' });
  }
}, LIVE_TEST_TIMEOUT_MS);

describeLive('SQS against the emulator', () => {
  it(
    'should graph the messages sent to and received from a queue',
    async () => {
      // Arrange
      const queueName = uniqueName(NAME_PREFIX);
      createdQueues.push(queueName);
      const created = await sendJson('/api/sqs/queues', 'POST', { name: queueName });
      expect(created.status).toBe(HTTP_CREATED);

      // Act
      await sendJson(`/api/sqs/queues/${queueName}/messages`, 'POST', { body: 'first' });
      await sendJson(`/api/sqs/queues/${queueName}/messages`, 'POST', { body: 'second' });
      await sendJson(`/api/sqs/queues/${queueName}/receive`, 'POST', { maxMessages: 1 });
      const metrics = await waitForSentMetric(queueName, 2);

      // Assert
      expect(metrics.map((metric) => metric.id)).toEqual([
        'messagesVisible',
        'ageOfOldestMessage',
        'messagesNotVisible',
        'messagesDelayed',
        'messagesSent',
        'messagesReceived',
        'messagesDeleted',
        'emptyReceives',
        'sentMessageSize',
      ]);
      expect(metricTotal(metrics, 'messagesSent')).toBe(2);
      expect(metricTotal(metrics, 'messagesReceived')).toBe(1);
      expect(metrics.find((metric) => metric.id === 'sentMessageSize')?.points).not.toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it('should answer 404 for the metrics of a queue that does not exist', async () => {
    // Act
    const response = await app.request(
      `/api/sqs/queues/${uniqueName(NAME_PREFIX)}-missing/metrics?${metricsQuery()}`,
    );

    // Assert
    expect(response.status).toBe(404);
  });
});
