import {
  GetDurableExecutionCommand,
  GetDurableExecutionHistoryCommand,
  LambdaClient,
  ListDurableExecutionsByFunctionCommand,
  StopDurableExecutionCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_ARN,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createDurableExecutionsRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const routes = withApiErrors(createDurableExecutionsRoutes(createTestLambdaContext()));
const EXECUTIONS_PATH = `/functions/${TEST_FUNCTION_NAME}/durable-executions`;
const EXECUTION_ARN = `${TEST_FUNCTION_ARN}:$LATEST/durable-execution/order-1/8d223847e71d46e0`;
const EXECUTION_PATH = `${EXECUTIONS_PATH}/${encodeURIComponent(EXECUTION_ARN)}`;
const STARTED = new Date('2026-12-18T09:36:40.169Z');
const ENDED = new Date('2026-12-18T09:36:41.448Z');

beforeEach(() => {
  lambdaMock.reset();
});

describe('Durable executions', () => {
  it('should list the executions with their version from the ARN, page by page', async () => {
    // Arrange
    lambdaMock
      .on(ListDurableExecutionsByFunctionCommand)
      .resolvesOnce({
        DurableExecutions: [
          {
            DurableExecutionArn: EXECUTION_ARN,
            DurableExecutionName: 'order-1',
            FunctionArn: TEST_FUNCTION_ARN,
            Status: 'SUCCEEDED',
            StartTimestamp: STARTED,
            EndTimestamp: ENDED,
          },
        ],
        NextMarker: 'page-2',
      })
      .resolvesOnce({
        DurableExecutions: [
          {
            DurableExecutionArn: `${TEST_FUNCTION_ARN}:2/durable-execution/order-2/1f`,
            DurableExecutionName: 'order-2',
            FunctionArn: TEST_FUNCTION_ARN,
            Status: 'RUNNING',
            StartTimestamp: STARTED,
          },
        ],
      });

    // Act
    const response = await callRoute(routes, `${EXECUTIONS_PATH}?status=RUNNING`);

    // Assert
    expect(response.body).toEqual({
      executions: [
        {
          arn: EXECUTION_ARN,
          name: 'order-1',
          status: 'SUCCEEDED',
          version: '$LATEST',
          startedAt: STARTED.toISOString(),
          endedAt: ENDED.toISOString(),
        },
        {
          arn: `${TEST_FUNCTION_ARN}:2/durable-execution/order-2/1f`,
          name: 'order-2',
          status: 'RUNNING',
          version: '2',
          startedAt: STARTED.toISOString(),
          endedAt: null,
        },
      ],
    });
    const calls = lambdaMock.commandCalls(ListDurableExecutionsByFunctionCommand);
    expect(calls[0]?.args[0].input).toMatchObject({
      FunctionName: TEST_FUNCTION_NAME,
      Statuses: ['RUNNING'],
    });
    expect(calls[1]?.args[0].input.Marker).toBe('page-2');
  });

  it('should refuse a status the API does not know', async () => {
    const response = await callRoute(routes, `${EXECUTIONS_PATH}?status=DONE`);

    expect(response.status).toBe(400);
  });

  it('should read an execution with its input, output and error', async () => {
    // Arrange
    lambdaMock.on(GetDurableExecutionCommand).resolves({
      DurableExecutionArn: EXECUTION_ARN,
      DurableExecutionName: 'order-1',
      FunctionArn: TEST_FUNCTION_ARN,
      Status: 'FAILED',
      StartTimestamp: STARTED,
      EndTimestamp: ENDED,
      InputPayload: '{"orderId":1}',
      Error: { ErrorType: 'ValueError', ErrorMessage: 'No stock', StackTrace: ['line 1'] },
      Version: '$LATEST',
      DurableConfig: { ExecutionTimeout: 600, RetentionPeriodInDays: 7 },
    });

    // Act
    const response = await callRoute(routes, EXECUTION_PATH);

    // Assert
    expect(lambdaMock.commandCalls(GetDurableExecutionCommand)[0]?.args[0].input).toEqual({
      DurableExecutionArn: EXECUTION_ARN,
    });
    expect(response.body).toMatchObject({
      execution: {
        name: 'order-1',
        status: 'FAILED',
        input: '{"orderId":1}',
        result: null,
        error: { type: 'ValueError', message: 'No stock', data: null, stackTrace: ['line 1'] },
        executionTimeout: 600,
        retentionPeriodInDays: 7,
      },
    });
  });

  it('should answer 404 for an execution of another function', async () => {
    // Arrange
    const otherArn = EXECUTION_ARN.replace(TEST_FUNCTION_NAME, 'other-function');

    // Act
    const response = await callRoute(routes, `${EXECUTIONS_PATH}/${encodeURIComponent(otherArn)}`);

    // Assert
    expect(response.status).toBe(404);
    expect(lambdaMock.commandCalls(GetDurableExecutionCommand)).toHaveLength(0);
  });

  it('should flatten the event history with payloads, waits and attempts', async () => {
    // Arrange
    lambdaMock.on(GetDurableExecutionHistoryCommand).resolves({
      Events: [
        {
          EventType: 'ExecutionStarted',
          EventId: 1,
          EventTimestamp: STARTED,
          ExecutionStartedDetails: { Input: { Payload: '{"orderId":1}' }, ExecutionTimeout: 600 },
        },
        {
          EventType: 'StepSucceeded',
          EventId: 3,
          Id: 'step-1',
          Name: 'reserve',
          EventTimestamp: STARTED,
          StepSucceededDetails: {
            Result: { Payload: '"reserved"' },
            RetryDetails: { CurrentAttempt: 1 },
          },
        },
        {
          EventType: 'WaitStarted',
          EventId: 4,
          Id: 'wait-1',
          Name: 'pause',
          EventTimestamp: STARTED,
          WaitStartedDetails: { Duration: 60, ScheduledEndTimestamp: ENDED },
        },
        {
          EventType: 'ExecutionStopped',
          EventId: 5,
          EventTimestamp: ENDED,
          ExecutionStoppedDetails: { Error: { Payload: {} } },
        },
      ],
    });

    // Act
    const response = await callRoute(routes, `${EXECUTION_PATH}/history`);

    // Assert
    expect(
      lambdaMock.commandCalls(GetDurableExecutionHistoryCommand)[0]?.args[0].input,
    ).toMatchObject({ DurableExecutionArn: EXECUTION_ARN, IncludeExecutionData: true });
    const { events } = response.body as { events: Record<string, unknown>[] };
    expect(events.map((event) => [event.eventType, event.name])).toEqual([
      ['ExecutionStarted', null],
      ['StepSucceeded', 'reserve'],
      ['WaitStarted', 'pause'],
      ['ExecutionStopped', null],
    ]);
    expect(events[0]?.input).toBe('{"orderId":1}');
    expect(events[1]).toMatchObject({ operationId: 'step-1', result: '"reserved"', attempt: 1 });
    expect(events[2]).toMatchObject({ waitSeconds: 60, scheduledEndAt: ENDED.toISOString() });
    // A stop without a reason carries an empty error object
    expect(events[3]?.error).toBeNull();
  });

  it('should stop an execution', async () => {
    // Arrange
    lambdaMock.on(StopDurableExecutionCommand).resolves({ StopTimestamp: ENDED });

    // Act
    const response = await callRoute(routes, `${EXECUTION_PATH}/stop`, 'POST');

    // Assert
    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(StopDurableExecutionCommand)[0]?.args[0].input).toEqual({
      DurableExecutionArn: EXECUTION_ARN,
    });
  });
});
