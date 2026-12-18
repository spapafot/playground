import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { GetAccountSettingsCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestLambdaContext, withApiErrors } from '../lambda-test-context.js';
import { createDashboardRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const cloudWatchMock = mockClient(CloudWatchClient);
const routes = withApiErrors(createDashboardRoutes(createTestLambdaContext()));

const CODE_STORAGE_LIMIT = 80_530_636_800;
const CODE_STORAGE_USED = 4096;
const ACCOUNT_CONCURRENCY = 1000;
const UNRESERVED_CONCURRENCY = 900;
const START_TIME = Date.parse('2026-12-18T09:00:00Z');
const END_TIME = Date.parse('2026-12-18T12:00:00Z');
const PERIOD_SECONDS = 300;
const METRICS_PATH = `/dashboard/metrics?startTime=${START_TIME}&endTime=${END_TIME}&period=${PERIOD_SECONDS}`;

describe('Lambda dashboard routes', () => {
  beforeEach(() => {
    lambdaMock.reset();
    cloudWatchMock.reset();
  });

  describe('GET /dashboard/account', () => {
    it('should return the function count, code storage and account concurrency', async () => {
      lambdaMock.on(GetAccountSettingsCommand).resolves({
        AccountLimit: {
          TotalCodeSize: CODE_STORAGE_LIMIT,
          ConcurrentExecutions: ACCOUNT_CONCURRENCY,
          UnreservedConcurrentExecutions: UNRESERVED_CONCURRENCY,
        },
        AccountUsage: { FunctionCount: 3, TotalCodeSize: CODE_STORAGE_USED },
      });

      const response = await callRoute(routes, '/dashboard/account');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        account: {
          functionCount: 3,
          codeStorageBytes: CODE_STORAGE_USED,
          codeStorageLimitBytes: CODE_STORAGE_LIMIT,
          concurrentExecutions: ACCOUNT_CONCURRENCY,
          unreservedConcurrentExecutions: UNRESERVED_CONCURRENCY,
        },
      });
    });
  });

  describe('GET /dashboard/metrics', () => {
    it('should combine every function with metric math and read concurrency as totals', async () => {
      cloudWatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          {
            Id: 'invocations',
            Timestamps: [new Date('2026-12-18T10:05:00Z'), new Date('2026-12-18T10:00:00Z')],
            Values: [2, 5],
          },
        ],
      });

      const response = await callRoute(routes, METRICS_PATH);

      expect(response.status).toBe(200);
      const queries =
        cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input.MetricDataQueries;
      expect(queries?.find((query) => query.Id === 'invocations')?.Expression).toBe(
        `SUM(SEARCH('{AWS/Lambda,FunctionName} MetricName="Invocations"', 'Sum', ${PERIOD_SECONDS}))`,
      );
      expect(queries?.find((query) => query.Id === 'unreservedConcurrentExecutions')).toMatchObject(
        {
          MetricStat: {
            Metric: { Namespace: 'AWS/Lambda', MetricName: 'UnreservedConcurrentExecutions' },
            Stat: 'Maximum',
          },
        },
      );
      const metrics = response.body?.metrics as { id: string; points: unknown[] }[];
      expect(metrics.find((metric) => metric.id === 'invocations')?.points).toEqual([
        { timestamp: '2026-12-18T10:00:00.000Z', value: 5 },
        { timestamp: '2026-12-18T10:05:00.000Z', value: 2 },
      ]);
      expect(metrics.find((metric) => metric.id === 'errors')?.points).toEqual([]);
    });

    it('should answer 400 when the window ends before it starts', async () => {
      const response = await callRoute(
        routes,
        `/dashboard/metrics?startTime=${END_TIME}&endTime=${START_TIME}&period=${PERIOD_SECONDS}`,
      );

      expect(response.status).toBe(400);
      expect(cloudWatchMock.commandCalls(GetMetricDataCommand)).toHaveLength(0);
    });
  });
});
