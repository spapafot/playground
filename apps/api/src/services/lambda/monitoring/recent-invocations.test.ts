import { GetFunctionConfigurationCommand, LambdaClient } from '@aws-sdk/client-lambda';
import {
  CloudWatchLogsClient,
  FilterLogEventsCommand,
  ResourceNotFoundException as LogsResourceNotFoundException,
} from '@aws-sdk/client-cloudwatch-logs';
import { listRecentInvocations } from './recent-invocations.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  TEST_FUNCTION_NAME as FUNCTION_NAME,
  createTestLambdaContext,
} from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);
const logsMock = mockClient(CloudWatchLogsClient);

const context = createTestLambdaContext();

beforeEach(() => {
  lambdaMock.reset();
  logsMock.reset();
});

describe('listRecentInvocations', () => {
  it('should list REPORT lines newest first', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    logsMock.on(FilterLogEventsCommand).resolves({
      events: [
        {
          timestamp: 1000,
          logStreamName: 'old',
          message: `REPORT RequestId: a\tDuration: 1.00 ms\tBilled Duration: 1 ms\tMemory Size: 128 MB`,
        },
        {
          timestamp: 2000,
          logStreamName: 'new',
          message: `REPORT RequestId: b\tDuration: 2.00 ms\tBilled Duration: 2 ms\tMemory Size: 128 MB`,
        },
      ],
    });

    // Act
    const invocations = await listRecentInvocations(context, FUNCTION_NAME);

    // Assert
    expect(invocations.map((item) => item.requestId)).toEqual(['b', 'a']);
    expect(logsMock.commandCalls(FilterLogEventsCommand)[0]?.args[0].input.logGroupName).toBe(
      `/aws/lambda/${FUNCTION_NAME}`,
    );
  });

  it('should read the reports of the JSON log format too', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    logsMock.on(FilterLogEventsCommand).resolves({
      events: [
        {
          timestamp: 1000,
          logStreamName: 'stream',
          message: JSON.stringify({
            type: 'platform.report',
            record: {
              requestId: 'json-a',
              metrics: {
                durationMs: 7.1,
                billedDurationMs: 8,
                memorySizeMB: 128,
                maxMemoryUsedMB: 1,
              },
            },
          }),
        },
      ],
    });

    // Act
    const invocations = await listRecentInvocations(context, FUNCTION_NAME);

    // Assert
    expect(invocations).toEqual([
      {
        timestamp: new Date(1000).toISOString(),
        logStreamName: 'stream',
        requestId: 'json-a',
        durationMs: 7.1,
        billedDurationMs: 8,
        memorySizeMb: 128,
        maxMemoryUsedMb: 1,
      },
    ]);
    expect(logsMock.commandCalls(FilterLogEventsCommand)[0]?.args[0].input.filterPattern).toBe(
      '?"REPORT RequestId" ?"platform.report"',
    );
  });

  it('should keep the invocations of one version by their log stream', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    logsMock.on(FilterLogEventsCommand).resolves({
      events: [
        {
          timestamp: 1000,
          logStreamName: '2026/12/18/[1]606d5989',
          message:
            'REPORT RequestId: a\tDuration: 1.00 ms\tBilled Duration: 1 ms\tMemory Size: 128 MB',
        },
        {
          timestamp: 2000,
          logStreamName: '2026/12/18/[$LATEST]2a793f9d',
          message:
            'REPORT RequestId: b\tDuration: 2.00 ms\tBilled Duration: 2 ms\tMemory Size: 128 MB',
        },
      ],
    });

    // Act
    const invocations = await listRecentInvocations(context, FUNCTION_NAME, '1');

    // Assert
    expect(invocations.map((item) => item.requestId)).toEqual(['a']);
  });

  it('should answer no invocations while the log group does not exist', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    logsMock
      .on(FilterLogEventsCommand)
      .rejects(new LogsResourceNotFoundException({ message: 'missing', $metadata: {} }));

    // Act and assert
    await expect(listRecentInvocations(context, FUNCTION_NAME)).resolves.toEqual([]);
  });
});
