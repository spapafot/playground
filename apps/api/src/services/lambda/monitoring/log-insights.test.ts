import {
  CloudWatchLogsClient,
  GetQueryResultsCommand,
  StartQueryCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { GetFunctionConfigurationCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createMonitoringRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const logsMock = mockClient(CloudWatchLogsClient);
const routes = withApiErrors(createMonitoringRoutes(createTestLambdaContext()));
const START_MS = 1_797_000_000_000;
const END_MS = START_MS + 3_600_000;
const WINDOW_QUERY = `startTime=${START_MS}&endTime=${END_MS}`;
const REQUEST_A = '2d97578b-5476-4259-b38d-76be8a6fd671';
const REQUEST_B = 'ba943d9a-f468-43f1-96ee-0f86cfc9ca4e';

function row(fields: Record<string, string>) {
  return Object.entries(fields).map(([field, value]) => ({ field, value }));
}

beforeEach(() => {
  lambdaMock.reset();
  logsMock.reset();
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  logsMock.on(StartQueryCommand).resolves({ queryId: 'q-1' });
});

describe('Monitor log tables', () => {
  it('should rank REPORT lines by GB-seconds of memory and billed duration', async () => {
    // Arrange
    logsMock.on(GetQueryResultsCommand).resolves({
      status: 'Complete',
      results: [
        row({
          '@timestamp': '2026-12-18 09:25:32.278',
          '@requestId': REQUEST_A,
          '@logStream': 'stream-a',
          '@billedDuration': '1509',
          '@memorySize': '1024000000',
        }),
        row({
          '@timestamp': '2026-12-18 09:25:33.292',
          '@requestId': REQUEST_B,
          '@logStream': 'stream-b',
          '@billedDuration': '2000',
          '@memorySize': '128000000',
        }),
      ],
    });

    // Act
    const response = await callRoute(
      routes,
      `/functions/${TEST_FUNCTION_NAME}/expensive-invocations?${WINDOW_QUERY}`,
    );

    // Assert
    expect(logsMock.commandCalls(StartQueryCommand)[0]?.args[0].input).toMatchObject({
      logGroupName: `/aws/lambda/${TEST_FUNCTION_NAME}`,
      startTime: START_MS / 1000,
      endTime: END_MS / 1000,
    });
    expect(response.body).toEqual({
      invocations: [
        {
          timestamp: '2026-12-18T09:25:32.278Z',
          requestId: REQUEST_A,
          logStreamName: 'stream-a',
          billedDurationMs: 1509,
          memorySizeMb: 1024,
          billedGbSeconds: 1.509,
        },
        {
          timestamp: '2026-12-18T09:25:33.292Z',
          requestId: REQUEST_B,
          logStreamName: 'stream-b',
          billedDurationMs: 2000,
          memorySizeMb: 128,
          billedGbSeconds: 0.25,
        },
      ],
    });
  });

  it('should rank the reports of the JSON log format with the Text ones', async () => {
    // Arrange
    logsMock.on(GetQueryResultsCommand).resolves({
      status: 'Complete',
      results: [
        row({
          '@timestamp': '2026-12-18 09:25:32.278',
          'record.requestId': REQUEST_A,
          '@logStream': 'stream-a',
          'record.metrics.billedDurationMs': '8',
          'record.metrics.memorySizeMB': '128',
        }),
        row({
          '@timestamp': '2026-12-18 09:25:33.292',
          '@requestId': REQUEST_B,
          '@logStream': 'stream-b',
          '@billedDuration': '2000',
          '@memorySize': '128000000',
        }),
      ],
    });

    // Act
    const response = await callRoute(
      routes,
      `/functions/${TEST_FUNCTION_NAME}/expensive-invocations?${WINDOW_QUERY}`,
    );

    // Assert
    expect(logsMock.commandCalls(StartQueryCommand)[0]?.args[0].input.queryString).toContain(
      'filter @type = "REPORT" or type = "platform.report"',
    );
    const { invocations } = response.body as {
      invocations: { requestId: string; billedDurationMs: number; memorySizeMb: number }[];
    };
    expect(invocations.map(({ requestId }) => requestId)).toEqual([REQUEST_B, REQUEST_A]);
    expect(invocations[1]).toMatchObject({ billedDurationMs: 8, memorySizeMb: 128 });
  });

  it('should list each failed request once, with the ID from the error line', async () => {
    // Arrange
    logsMock
      .on(GetQueryResultsCommand)
      .resolvesOnce({ status: 'Running' })
      .resolves({
        status: 'Complete',
        results: [
          row({
            '@timestamp': '2026-12-18 09:25:33.292',
            '@requestId': REQUEST_B,
            '@logStream': 'stream-b',
            '@message': `REPORT RequestId: ${REQUEST_B}\tDuration: 1000.41 ms\tStatus: timeout`,
          }),
          row({
            '@timestamp': '2026-12-18 09:25:33.290',
            '@logStream': 'stream-b',
            '@message': `2026-12-18T09:25:33.290Z\t${REQUEST_B}\tTask timed out after 1.00 seconds`,
          }),
          row({
            '@timestamp': '2026-12-18 09:25:32.278',
            '@logStream': 'stream-a',
            '@message': `2026-12-18T09:25:32.286Z\t${REQUEST_A}\tERROR\tInvoke Error \t{"errorType":"TypeError"}`,
          }),
        ],
      });

    // Act
    const response = await callRoute(
      routes,
      `/functions/${TEST_FUNCTION_NAME}/failed-invocations?${WINDOW_QUERY}`,
    );

    // Assert
    const { invocations } = response.body as { invocations: { requestId: string }[] };
    expect(invocations.map((invocation) => invocation.requestId)).toEqual([REQUEST_B, REQUEST_A]);
  });

  it('should narrow both tables to the log streams of one version', async () => {
    // Arrange
    logsMock.on(GetQueryResultsCommand).resolves({ status: 'Complete', results: [] });

    // Act
    await callRoute(
      routes,
      `/functions/${TEST_FUNCTION_NAME}/expensive-invocations?${WINDOW_QUERY}&version=3`,
    );
    await callRoute(
      routes,
      `/functions/${TEST_FUNCTION_NAME}/failed-invocations?${WINDOW_QUERY}&version=3`,
    );

    // Assert
    const queries = logsMock
      .commandCalls(StartQueryCommand)
      .map((call) => call.args[0].input.queryString);
    expect(queries).toHaveLength(2);
    for (const query of queries) {
      expect(query).toContain('| filter @logStream like /\\[3\\]/');
    }
  });

  it('should report a failed query as a server error', async () => {
    // Arrange
    logsMock.on(GetQueryResultsCommand).resolves({ status: 'Failed' });

    // Act
    const response = await callRoute(
      routes,
      `/functions/${TEST_FUNCTION_NAME}/failed-invocations?${WINDOW_QUERY}`,
    );

    // Assert
    expect(response.status).toBe(500);
  });

  it('should refuse a window that ends before it starts', async () => {
    const response = await callRoute(
      routes,
      `/functions/${TEST_FUNCTION_NAME}/failed-invocations?startTime=${END_MS}&endTime=${START_MS}`,
    );

    expect(response.status).toBe(400);
  });
});
