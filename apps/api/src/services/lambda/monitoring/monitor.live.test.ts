import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { MetricSeries } from './function-metrics.js';
import type { ExpensiveInvocation, FailedInvocation } from './log-insights.js';

const FAILING_CODE = `export const handler = async (event) => {
  if (event.fail) throw new TypeError('boom');
  return 1;
};
`;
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
});
