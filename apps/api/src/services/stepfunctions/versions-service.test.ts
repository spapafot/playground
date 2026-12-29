import {
  DescribeStateMachineAliasCommand,
  DescribeStateMachineCommand,
  ListExecutionsCommand,
  ListStateMachineVersionsCommand,
  UpdateStateMachineAliasCommand,
} from '@aws-sdk/client-sfn';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, createTestContext, TEST_MACHINE_ARN } from './stepfunctions-test-context.js';
import { listVersions, updateAlias } from './versions-service.js';

const CREATED = new Date('2026-12-01T10:00:00Z');
const LAST_START = new Date('2026-12-02T10:00:00Z');

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

describe('listVersions', () => {
  beforeEach(() => {
    test.mocks.sfn.on(ListStateMachineVersionsCommand).resolves({
      stateMachineVersions: [
        { stateMachineVersionArn: `${TEST_MACHINE_ARN}:2`, creationDate: CREATED },
      ],
    });
    test.mocks.sfn
      .on(DescribeStateMachineCommand)
      .resolves({ $metadata: {}, description: 'Second' });
  });

  it('should add the description and the start of the newest execution', async () => {
    // Arrange
    test.mocks.sfn.on(ListExecutionsCommand).resolves({
      executions: [
        {
          executionArn: 'x',
          stateMachineArn: TEST_MACHINE_ARN,
          name: 'x',
          status: 'RUNNING',
          startDate: LAST_START,
        },
      ],
    });

    // Act and assert
    expect(await listVersions(test.context, 'orders')).toEqual([
      {
        version: '2',
        arn: `${TEST_MACHINE_ARN}:2`,
        description: 'Second',
        createdAt: CREATED.toISOString(),
        lastExecutedAt: LAST_START.toISOString(),
      },
    ]);
  });

  it('should list the versions of an Express state machine, which keeps no executions', async () => {
    // Arrange
    test.mocks.sfn.on(ListExecutionsCommand).rejects(awsError('StateMachineTypeNotSupported'));

    // Act
    const [version] = await listVersions(test.context, 'orders');

    // Assert
    expect(version?.lastExecutedAt).toBeNull();
  });
});

describe('updateAlias', () => {
  const stored = [{ version: '1', weight: 100 }];
  const wanted = [
    { version: '1', weight: 90 },
    { version: '2', weight: 10 },
  ];

  beforeEach(() => {
    test.mocks.sfn.on(DescribeStateMachineAliasCommand).resolves({
      name: 'live',
      routingConfiguration: [{ stateMachineVersionArn: `${TEST_MACHINE_ARN}:1`, weight: 100 }],
    });
  });

  it('should send the new routes with the ARNs of the versions', async () => {
    // Act
    await updateAlias(test.context, 'orders', 'live', { routes: wanted, loadedRoutes: stored });

    // Assert
    expect(test.mocks.sfn.commandCalls(UpdateStateMachineAliasCommand)[0]?.args[0].input).toEqual({
      stateMachineAliasArn: `${TEST_MACHINE_ARN}:live`,
      description: undefined,
      routingConfiguration: [
        { stateMachineVersionArn: `${TEST_MACHINE_ARN}:1`, weight: 90 },
        { stateMachineVersionArn: `${TEST_MACHINE_ARN}:2`, weight: 10 },
      ],
    });
  });

  it('should refuse routes that replace a change made elsewhere', async () => {
    await expect(
      updateAlias(test.context, 'orders', 'live', {
        routes: wanted,
        loadedRoutes: [{ version: '3', weight: 100 }],
      }),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
  });
});
