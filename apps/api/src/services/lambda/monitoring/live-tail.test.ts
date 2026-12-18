import {
  CloudWatchLogsClient,
  FilterLogEventsCommand,
  ResourceNotFoundException as LogsResourceNotFoundException,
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
const EVENTS_PATH = `/functions/${TEST_FUNCTION_NAME}/log-events`;
const START_MS = 1_763_200_000_000;

beforeEach(() => {
  lambdaMock.reset();
  logsMock.reset();
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
});

describe('Live Tail log events', () => {
  it("should read the function's log group from the start time, oldest first", async () => {
    // Arrange
    logsMock
      .on(FilterLogEventsCommand)
      .resolvesOnce({
        events: [{ eventId: 'b', timestamp: START_MS + 2, logStreamName: 's', message: 'second' }],
        nextToken: 'page-2',
      })
      .resolvesOnce({
        events: [{ eventId: 'a', timestamp: START_MS + 1, logStreamName: 's', message: 'first' }],
      });

    // Act
    const response = await callRoute(
      routes,
      `${EVENTS_PATH}?startTime=${START_MS}&filterPattern=ERROR`,
    );

    // Assert
    expect(logsMock.commandCalls(FilterLogEventsCommand)[0]?.args[0].input).toEqual({
      logGroupName: `/aws/lambda/${TEST_FUNCTION_NAME}`,
      startTime: START_MS,
      filterPattern: 'ERROR',
      nextToken: undefined,
    });
    expect(response.body).toEqual({
      logGroup: `/aws/lambda/${TEST_FUNCTION_NAME}`,
      events: [
        {
          eventId: 'a',
          timestamp: new Date(START_MS + 1).toISOString(),
          logStreamName: 's',
          message: 'first',
        },
        {
          eventId: 'b',
          timestamp: new Date(START_MS + 2).toISOString(),
          logStreamName: 's',
          message: 'second',
        },
      ],
    });
  });

  it('should answer no events before the log group exists', async () => {
    // Arrange
    logsMock
      .on(FilterLogEventsCommand)
      .rejects(new LogsResourceNotFoundException({ message: 'No group', $metadata: {} }));

    // Act
    const response = await callRoute(routes, `${EVENTS_PATH}?startTime=${START_MS}`);

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ events: [] });
  });

  it('should refuse a missing start time', async () => {
    const response = await callRoute(routes, EVENTS_PATH);

    expect(response.status).toBe(400);
  });
});
