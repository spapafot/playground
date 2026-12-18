import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { MetricSeries } from './function-metrics.js';
import type { InvocationResult } from '../invocations/invocations-service.js';
import type { ExpensiveInvocation, FailedInvocation } from './log-insights.js';
import type { RecentInvocation } from './recent-invocations.js';

const FAILING_CODE = `export const handler = async (event) => {
  if (event.fail) throw new TypeError('boom');
  return 1;
};
`;
const SLOW_CODE = `export const handler = async () => {
  await new Promise((resolve) => setTimeout(resolve, 3000));
  return 1;
};
`;
const SHORTEST_TIMEOUT_SECONDS = 1;
const WINDOW_MS = 3_600_000;
const PERIOD_SECONDS = 60;
const MEMORY_MB = 128;

function total(metrics: MetricSeries[], id: string): number {
  const points = metrics.find((metric) => metric.id === id)?.points ?? [];
  return points.reduce((sum, point) => sum + point.value, 0);
}

describeLive('Lambda Monitor tab against the live emulator', () => {
  const live = createLambdaLiveContext();

  afterAll(() => live.cleanUp(), LIVE_TEST_TIMEOUT_MS);

  it(
    'should graph asynchronous events per resource and list the costly and failed invocations',
    async () => {
      // Arrange
      const functionName = await live.createFunction({ code: FAILING_CODE });
      const invokePath = `/lambda/functions/${functionName}/invoke`;
      const startTime = Date.now() - WINDOW_MS;
      const windowQuery = () => `startTime=${startTime}&endTime=${Date.now() + WINDOW_MS}`;

      // Act
      await live.expectOk(invokePath, 'POST', { payload: '{}' });
      await live.expectOk(invokePath, 'POST', { payload: '{"fail":true}' });
      await live.expectOk(invokePath, 'POST', { payload: '{}', invocationType: 'Event' });
      const metrics = await live.waitFor('the asynchronous event metrics', async () => {
        const { metrics: series } = await live.expectOk<{ metrics: MetricSeries[] }>(
          `/lambda/functions/${functionName}/metrics?${windowQuery()}&period=${PERIOD_SECONDS}&resource=${functionName}`,
        );
        // The event age is recorded when the queued event runs, after it is received
        return total(series, 'asyncEventsReceived') > 0 &&
          total(series, 'asyncEventAgeMaximum') > 0 &&
          total(series, 'invocations') >= 3
          ? series
          : undefined;
      });
      const failed = await live.waitFor('the failed invocation', async () => {
        const body = await live.expectOk<{ invocations: FailedInvocation[] }>(
          `/lambda/functions/${functionName}/failed-invocations?${windowQuery()}`,
        );
        return body.invocations.length > 0 ? body.invocations : undefined;
      });
      const { invocations: expensive } = await live.expectOk<{
        invocations: ExpensiveInvocation[];
      }>(`/lambda/functions/${functionName}/expensive-invocations?${windowQuery()}`);

      // Assert
      expect(total(metrics, 'errors')).toBe(1);
      expect(failed).toHaveLength(1);
      expect(failed[0]?.message).toContain('TypeError');
      expect(expensive.length).toBeGreaterThanOrEqual(2);
      expect(expensive[0]?.memorySizeMb).toBe(MEMORY_MB);
      expect(expensive[0]?.billedGbSeconds).toBeGreaterThan(0);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should read the report of each invocation in the JSON log format',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      await live.expectOk(`/lambda/functions/${functionName}/configuration`, 'PATCH', {
        logging: { logFormat: 'JSON', logGroup: `/aws/lambda/${functionName}` },
      });
      const startTime = Date.now() - WINDOW_MS;
      const windowQuery = `startTime=${startTime}&endTime=${Date.now() + WINDOW_MS}`;

      // Act
      const { result } = await live.expectOk<{ result: InvocationResult }>(
        `/lambda/functions/${functionName}/invoke`,
        'POST',
        { payload: '{}' },
      );
      const recent = await live.waitFor('the invocation in Recent invocations', async () => {
        const body = await live.expectOk<{ invocations: RecentInvocation[] }>(
          `/lambda/functions/${functionName}/invocations`,
        );
        return body.invocations.length > 0 ? body.invocations : undefined;
      });
      const { invocations: expensive } = await live.expectOk<{
        invocations: ExpensiveInvocation[];
      }>(`/lambda/functions/${functionName}/expensive-invocations?${windowQuery}`);

      // Assert
      expect(result.report).toMatchObject({
        requestId: recent[0]?.requestId,
        memorySizeMb: MEMORY_MB,
      });
      expect(result.report?.billedDurationMs).toBeGreaterThan(0);
      expect(recent[0]).toMatchObject({ memorySizeMb: MEMORY_MB });
      expect(recent[0]?.billedDurationMs).toBeGreaterThan(0);
      expect(expensive).toHaveLength(1);
      expect(expensive[0]).toMatchObject({
        requestId: recent[0]?.requestId,
        memorySizeMb: MEMORY_MB,
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should list a timeout in the JSON log format among the failed invocations',
    async () => {
      // Arrange
      const functionName = await live.createFunction({ code: SLOW_CODE });
      await live.expectOk(`/lambda/functions/${functionName}/configuration`, 'PATCH', {
        timeout: SHORTEST_TIMEOUT_SECONDS,
        logging: { logFormat: 'JSON', logGroup: `/aws/lambda/${functionName}` },
      });
      const startTime = Date.now() - WINDOW_MS;
      const windowQuery = `startTime=${startTime}&endTime=${Date.now() + WINDOW_MS}`;

      // Act
      const { result } = await live.expectOk<{ result: InvocationResult }>(
        `/lambda/functions/${functionName}/invoke`,
        'POST',
        { payload: '{}' },
      );
      const failed = await live.waitFor('the timeout in Failed invocations', async () => {
        const body = await live.expectOk<{ invocations: FailedInvocation[] }>(
          `/lambda/functions/${functionName}/failed-invocations?${windowQuery}`,
        );
        return body.invocations.length > 0 ? body.invocations : undefined;
      });

      // Assert
      expect(failed).toHaveLength(1);
      expect(failed[0]?.requestId).toBe(result.report?.requestId);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
