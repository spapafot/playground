import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import type { MetricSeries } from '../../shared/metric-data.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { AccountSummary } from './dashboard-service.js';

const live = createLambdaLiveContext();
const HOUR_MS = 3_600_000;
const PERIOD_SECONDS = 60;

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

describeLive('Lambda dashboard (live)', () => {
  it(
    'should count the account functions and graph their invocations together',
    async () => {
      const functionName = await live.createFunction();
      await live.expectOk(`/lambda/functions/${functionName}/invoke`, 'POST', { payload: '{}' });

      const { account } = await live.expectOk<{ account: AccountSummary }>(
        '/lambda/dashboard/account',
      );
      expect(account.functionCount).toBeGreaterThanOrEqual(1);
      expect(account.codeStorageBytes).toBeGreaterThan(0);
      expect(account.codeStorageLimitBytes).toBeGreaterThan(account.codeStorageBytes);
      expect(account.concurrentExecutions).toBeGreaterThan(0);

      const now = Date.now();
      const metrics = await live.waitFor('account invocations', async () => {
        const { metrics: series } = await live.expectOk<{ metrics: MetricSeries[] }>(
          `/lambda/dashboard/metrics?startTime=${now - HOUR_MS}&endTime=${now + HOUR_MS}&period=${PERIOD_SECONDS}`,
        );
        const invocations = series.find((metric) => metric.id === 'invocations')?.points ?? [];
        return invocations.length > 0 ? series : undefined;
      });
      const total = metrics
        .find((metric) => metric.id === 'invocations')
        ?.points.reduce((sum, point) => sum + point.value, 0);
      expect(total).toBeGreaterThanOrEqual(1);
      expect(metrics.map((metric) => metric.id)).toContain('unreservedConcurrentExecutions');
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
