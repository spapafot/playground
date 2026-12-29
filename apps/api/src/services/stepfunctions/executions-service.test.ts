import {
  DescribeStateMachineCommand,
  GetExecutionHistoryCommand,
  ListExecutionsCommand,
  ListStateMachinesCommand,
} from '@aws-sdk/client-sfn';
import { beforeEach, describe, expect, it } from 'vitest';
import { countExecutions, listExecutionEvents, listExecutions } from './executions-service.js';
import {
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
