import {
  DescribeExecutionCommand,
  DescribeStateMachineCommand,
  GetExecutionHistoryCommand,
  ListExecutionsCommand,
  ListStateMachinesCommand,
  StartExecutionCommand,
  StopExecutionCommand,
} from '@aws-sdk/client-sfn';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  countExecutions,
  listExecutionEvents,
  listExecutions,
  startExecution,
  stopExecution,
} from './executions-service.js';
import {
  awsError,
  createTestContext,
  TEST_ACCOUNT_ID,
  TEST_MACHINE_ARN,
} from './stepfunctions-test-context.js';

const STARTED = new Date('2026-12-01T10:00:00Z');
const EXECUTION_ARN = `arn:aws:states:us-east-1:${TEST_ACCOUNT_ID}:execution:orders:first`;

function execution(status: 'RUNNING' | 'FAILED') {
  return {
    executionArn: EXECUTION_ARN,
    stateMachineArn: TEST_MACHINE_ARN,
    name: 'first',
    status,
    startDate: STARTED,
    stateMachineVersionArn: `${TEST_MACHINE_ARN}:2`,
    stateMachineAliasArn: `${TEST_MACHINE_ARN}:live`,
  };
}

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

describe('listExecutions', () => {
  it('should name the version and the alias, and pass on the token of the next page', async () => {
    // Arrange
    test.mocks.sfn
      .on(ListExecutionsCommand)
      .resolves({ executions: [execution('RUNNING')], nextToken: 'more' });

    // Act
    const page = await listExecutions(test.context, 'orders', { qualifier: 'live' });

    // Assert
    expect(page).toEqual({
      nextToken: 'more',
      executions: [
        {
          name: 'first',
          arn: EXECUTION_ARN,
          status: 'RUNNING',
          startedAt: STARTED.toISOString(),
          stoppedAt: null,
          redriveCount: 0,
          version: '2',
          alias: 'live',
        },
      ],
    });
    expect(test.mocks.sfn.commandCalls(ListExecutionsCommand)[0]?.args[0].input).toMatchObject({
      stateMachineArn: `${TEST_MACHINE_ARN}:live`,
    });
  });
});

describe('countExecutions', () => {
  it('should count every page of a Standard state machine and skip an Express one', async () => {
    // Arrange
    const item = { stateMachineArn: TEST_MACHINE_ARN, name: 'orders', creationDate: STARTED };
    test.mocks.sfn.on(ListStateMachinesCommand).resolves({
      stateMachines: [
        { ...item, type: 'STANDARD' },
        { ...item, name: 'fast', stateMachineArn: `${TEST_MACHINE_ARN}-fast`, type: 'EXPRESS' },
      ],
    });
    test.mocks.sfn.on(DescribeStateMachineCommand).resolves({ $metadata: {}, status: 'ACTIVE' });
    test.mocks.sfn
      .on(ListExecutionsCommand)
      .resolvesOnce({ executions: [execution('FAILED')], nextToken: 'more' })
      .resolves({ executions: [execution('FAILED'), execution('RUNNING')] });

    // Act
    const counts = await countExecutions(test.context);

    // Assert
    expect(Object.keys(counts)).toEqual(['orders']);
    expect(counts.orders).toMatchObject({ FAILED: 2, RUNNING: 1, SUCCEEDED: 0 });
  });
});

describe('listExecutionEvents', () => {
  it('should answer the details of each event without the type names of the emulator', async () => {
    // Arrange
    test.mocks.sfn.on(GetExecutionHistoryCommand).resolves({
      events: [
        {
          id: 2,
          previousEventId: 1,
          type: 'TaskStateEntered',
          timestamp: STARTED,
          stateEnteredEventDetails: {
            name: 'Pay',
            input: '{}',
            inputDetails: { truncated: false, __type: 'Details' },
            __type: 'StateEnteredEventDetails',
          } as never,
        },
        { id: 3, previousEventId: 2, type: 'MapStateSucceeded', timestamp: STARTED },
      ],
    });

    // Act
    const { events, nextToken } = await listExecutionEvents(test.context, 'orders', 'first');

    // Assert
    expect(nextToken).toBeNull();
    expect(events).toEqual([
      {
        id: 2,
        previousEventId: 1,
        type: 'TaskStateEntered',
        timestamp: STARTED.toISOString(),
        details: { name: 'Pay', input: '{}', inputDetails: { truncated: false } },
      },
      {
        id: 3,
        previousEventId: 2,
        type: 'MapStateSucceeded',
        timestamp: STARTED.toISOString(),
        details: {},
      },
    ]);
  });
});

describe('startExecution', () => {
  it('should refuse the name of an execution that runs, which Step Functions answers', async () => {
    // Arrange
    test.mocks.sfn.on(DescribeExecutionCommand).resolves({ $metadata: {}, status: 'RUNNING' });

    // Act
    const starting = startExecution(test.context, 'orders', { name: 'first', input: '{}' });

    // Assert
    await expect(starting).rejects.toMatchObject({
      name: 'ExecutionAlreadyExists',
      $metadata: { httpStatusCode: 409 },
    });
    expect(test.mocks.sfn.commandCalls(StartExecutionCommand)).toHaveLength(0);
  });

  it('should start an execution with a free name', async () => {
    // Arrange
    test.mocks.sfn.on(DescribeExecutionCommand).rejects(awsError('ExecutionDoesNotExist'));
    test.mocks.sfn.on(StartExecutionCommand).resolves({ executionArn: EXECUTION_ARN });

    // Act
    const started = await startExecution(test.context, 'orders', { name: 'first', input: '{}' });

    // Assert
    expect(started).toEqual({ name: 'first', arn: EXECUTION_ARN });
  });
});

describe('stopExecution', () => {
  it('should say when the execution had ended before', async () => {
    // Arrange
    test.mocks.sfn.on(DescribeExecutionCommand).resolves({ $metadata: {}, status: 'FAILED' });

    // Act and Assert
    await expect(stopExecution(test.context, 'orders', 'first', {})).rejects.toMatchObject({
      name: 'ExecutionNotRunning',
      message: 'The execution first ended before it was stopped, with the status FAILED.',
      $metadata: { httpStatusCode: 409 },
    });
    expect(test.mocks.sfn.commandCalls(StopExecutionCommand)).toHaveLength(0);
  });

  it('should stop an execution that runs', async () => {
    // Arrange
    test.mocks.sfn.on(DescribeExecutionCommand).resolves({ $metadata: {}, status: 'RUNNING' });
    test.mocks.sfn.on(StopExecutionCommand).resolves({});

    // Act
    await stopExecution(test.context, 'orders', 'first', { error: 'Mine', cause: '' });

    // Assert
    expect(test.mocks.sfn.commandCalls(StopExecutionCommand)[0]?.args[0].input).toEqual({
      executionArn: EXECUTION_ARN,
      error: 'Mine',
      cause: undefined,
    });
  });
});
