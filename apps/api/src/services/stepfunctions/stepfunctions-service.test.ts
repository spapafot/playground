import { CreateLogGroupCommand, DeleteLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateStateMachineCommand,
  DescribeStateMachineCommand,
  ListStateMachinesCommand,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateStateMachineCommand,
  ValidateStateMachineDefinitionCommand,
} from '@aws-sdk/client-sfn';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  createTestContext,
  TEST_ACCOUNT_ID,
  TEST_MACHINE_ARN,
  TEST_ROLE_ARN,
} from './stepfunctions-test-context.js';
import {
  createStateMachine,
  getStateMachine,
  listStateMachines,
  listStateMachinesOfFunction,
  setStateMachineTags,
  updateStateMachine,
  validateDefinition,
} from './stepfunctions-service.js';

const DEFINITION = '{\n   "StartAt": "A",\n   "States": {}\n}\n';
const LOG_GROUP = '/aws/vendedlogs/states/orders-Logs';
const LOG_GROUP_ARN = `arn:aws:logs:us-east-1:${TEST_ACCOUNT_ID}:log-group:${LOG_GROUP}:*`;
const NO_LOGGING = { level: 'OFF', includesExecutionData: false, logGroupName: null } as const;
const FULL_LOGGING = {
  level: 'ALL',
  includesExecutionData: true,
  logGroupName: LOG_GROUP,
} as const;

const STORED = {
  $metadata: {},
  name: 'orders',
  stateMachineArn: TEST_MACHINE_ARN,
  type: 'STANDARD' as const,
  status: 'ACTIVE' as const,
  creationDate: new Date('2026-12-01T10:00:00Z'),
  definition: DEFINITION,
  roleArn: TEST_ROLE_ARN,
  loggingConfiguration: { level: 'OFF' as const, includeExecutionData: false },
  tracingConfiguration: { enabled: false },
  encryptionConfiguration: { type: 'AWS_OWNED_KEY' as const },
};

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
  test.mocks.sfn.on(DescribeStateMachineCommand).resolves(STORED);
  test.mocks.sfn.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'team', value: 'web' }] });
});

function sentUpdate() {
  return test.mocks.sfn.commandCalls(UpdateStateMachineCommand)[0]?.args[0].input;
}

describe('listStateMachines', () => {
  it('should add the status and leave out a state machine that is gone meanwhile', async () => {
    // Arrange
    const { context, mocks } = test;
    const item = {
      name: 'orders',
      stateMachineArn: TEST_MACHINE_ARN,
      type: 'STANDARD' as const,
      creationDate: STORED.creationDate,
    };
    const goneArn = `${TEST_MACHINE_ARN}-gone`;
    mocks.sfn
      .on(ListStateMachinesCommand)
      .resolvesOnce({ stateMachines: [item], nextToken: 'more' })
      .resolves({ stateMachines: [{ ...item, name: 'orders-gone', stateMachineArn: goneArn }] });
    mocks.sfn
      .on(DescribeStateMachineCommand, { stateMachineArn: TEST_MACHINE_ARN })
      .resolves({ ...STORED, status: 'DELETING' })
      .on(DescribeStateMachineCommand, { stateMachineArn: goneArn })
      .rejects(awsError('StateMachineDoesNotExist'));

    // Act
    const stateMachines = await listStateMachines(context);

    // Assert
    expect(stateMachines).toEqual([
      {
        name: 'orders',
        arn: TEST_MACHINE_ARN,
        type: 'STANDARD',
        status: 'DELETING',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ]);
  });
});

describe('listStateMachinesOfFunction', () => {
  it('should name a state machine whose key cannot be used, and check the others', async () => {
    // Arrange
    const { context, mocks } = test;
    const definition = JSON.stringify({
      StartAt: 'Pay',
      States: {
        Pay: {
          Type: 'Task',
          Resource: 'arn:aws:states:::lambda:invoke',
          Parameters: { FunctionName: 'pay' },
          End: true,
        },
      },
    });
    const lockedArn = `${TEST_MACHINE_ARN}-locked`;
    const item = { type: 'STANDARD' as const, creationDate: STORED.creationDate };
    mocks.sfn.on(ListStateMachinesCommand).resolves({
      stateMachines: [
        { ...item, name: 'orders-locked', stateMachineArn: lockedArn },
        { ...item, name: 'orders', stateMachineArn: TEST_MACHINE_ARN },
      ],
    });
    mocks.sfn
      .on(DescribeStateMachineCommand, { stateMachineArn: TEST_MACHINE_ARN })
      .resolves({ ...STORED, definition })
      .on(DescribeStateMachineCommand, { stateMachineArn: lockedArn })
      .rejects(awsError('KmsInvalidStateException'));

    // Act
    const found = await listStateMachinesOfFunction(context, 'pay');

    // Assert
    expect(found.stateMachines.map(({ name }) => name)).toEqual(['orders']);
    expect(found.unreadableNames).toEqual(['orders-locked']);
  });

  it('should fail when Step Functions does', async () => {
    const { context, mocks } = test;
    mocks.sfn.on(ListStateMachinesCommand).resolves({
      stateMachines: [
        {
          name: 'orders',
          stateMachineArn: TEST_MACHINE_ARN,
          type: 'STANDARD',
          creationDate: STORED.creationDate,
        },
      ],
    });
    mocks.sfn.on(DescribeStateMachineCommand).rejects(awsError('InternalFailure'));

    await expect(listStateMachinesOfFunction(context, 'pay')).rejects.toThrow();
  });
});

describe('getStateMachine', () => {
  it('should keep the layout of the definition and name the log group', async () => {
    // Arrange
    test.mocks.sfn.on(DescribeStateMachineCommand).resolves({
      ...STORED,
      loggingConfiguration: {
        level: 'ERROR',
        includeExecutionData: true,
        destinations: [{ cloudWatchLogsLogGroup: { logGroupArn: LOG_GROUP_ARN } }],
      },
    });

    // Act
    const stateMachine = await getStateMachine(test.context, 'orders');

    // Assert
    expect(stateMachine).toMatchObject({
      definition: DEFINITION,
      logging: { level: 'ERROR', includesExecutionData: true, logGroupName: LOG_GROUP },
      isTracingEnabled: false,
      kmsKeyId: null,
      tags: { team: 'web' },
    });
  });
});

describe('createStateMachine', () => {
  beforeEach(() => {
    test.mocks.sfn.on(DescribeStateMachineCommand).rejects(awsError('StateMachineDoesNotExist'));
  });

  const input = {
    name: 'orders',
    type: 'STANDARD' as const,
    definition: DEFINITION,
    roleArn: TEST_ROLE_ARN,
    logging: FULL_LOGGING,
    isTracingEnabled: true,
    kmsKeyId: 'alias/orders',
    tags: { team: 'web' },
    publishesVersion: true,
  };

  it('should refuse a taken name, for which Step Functions answers the other one', async () => {
    // Arrange
    test.mocks.sfn.on(DescribeStateMachineCommand).resolves(STORED);

    // Act and Assert
    await expect(createStateMachine(test.context, input)).rejects.toMatchObject({
      name: 'StateMachineAlreadyExists',
      message: 'A state machine with the name orders already exists.',
      $metadata: { httpStatusCode: 409 },
    });
    expect(test.mocks.sfn.commandCalls(CreateStateMachineCommand)).toHaveLength(0);
    expect(test.mocks.logs.commandCalls(CreateLogGroupCommand)).toHaveLength(0);
  });

  it('should make the log group and send every setting', async () => {
    // Arrange
    test.mocks.sfn.on(CreateStateMachineCommand).resolves({ stateMachineArn: TEST_MACHINE_ARN });

    // Act
    const created = await createStateMachine(test.context, input);

    // Assert
    expect(created).toEqual({ name: 'orders', arn: TEST_MACHINE_ARN });
    expect(test.mocks.logs.commandCalls(CreateLogGroupCommand)[0]?.args[0].input).toEqual({
      logGroupName: LOG_GROUP,
    });
    expect(test.mocks.sfn.commandCalls(CreateStateMachineCommand)[0]?.args[0].input).toEqual({
      name: 'orders',
      type: 'STANDARD',
      definition: DEFINITION,
      roleArn: TEST_ROLE_ARN,
      loggingConfiguration: {
        level: 'ALL',
        includeExecutionData: true,
        destinations: [{ cloudWatchLogsLogGroup: { logGroupArn: LOG_GROUP_ARN } }],
      },
      tracingConfiguration: { enabled: true },
      encryptionConfiguration: {
        type: 'CUSTOMER_MANAGED_KMS_KEY',
        kmsKeyId: 'alias/orders',
        kmsDataKeyReusePeriodSeconds: undefined,
      },
      tags: [{ key: 'team', value: 'web' }],
      publish: true,
    });
  });

  it('should delete the log group that it made when the create is refused', async () => {
    // Arrange
    test.mocks.sfn.on(CreateStateMachineCommand).rejects(awsError('InvalidDefinition'));

    // Act and assert
    await expect(createStateMachine(test.context, input)).rejects.toThrow('InvalidDefinition');
    expect(test.mocks.logs.commandCalls(DeleteLogGroupCommand)).toHaveLength(1);
  });

  it('should keep a log group that existed before when the create is refused', async () => {
    // Arrange
    test.mocks.logs.on(CreateLogGroupCommand).rejects(awsError('ResourceAlreadyExistsException'));
    test.mocks.sfn.on(CreateStateMachineCommand).rejects(awsError('InvalidDefinition'));

    // Act and assert
    await expect(createStateMachine(test.context, input)).rejects.toThrow('InvalidDefinition');
    expect(test.mocks.logs.commandCalls(DeleteLogGroupCommand)).toHaveLength(0);
  });
});

describe('updateStateMachine', () => {
  it('should send only the settings that changed', async () => {
    // Act
    await updateStateMachine(test.context, 'orders', {
      definition: DEFINITION,
      roleArn: `${TEST_ROLE_ARN}-2`,
      logging: NO_LOGGING,
      isTracingEnabled: true,
    });

    // Assert
    expect(sentUpdate()).toEqual({
      stateMachineArn: TEST_MACHINE_ARN,
      roleArn: `${TEST_ROLE_ARN}-2`,
      tracingConfiguration: { enabled: true },
    });
  });

  it('should send nothing without a change', async () => {
    // Act
    await updateStateMachine(test.context, 'orders', { definition: DEFINITION, kmsKeyId: null });

    // Assert
    expect(sentUpdate()).toBeUndefined();
  });

  it('should send the stored definition with a new key', async () => {
    // Act
    await updateStateMachine(test.context, 'orders', { kmsKeyId: 'key-1' });

    // Assert
    expect(sentUpdate()).toMatchObject({
      definition: DEFINITION,
      encryptionConfiguration: { type: 'CUSTOMER_MANAGED_KMS_KEY', kmsKeyId: 'key-1' },
    });
  });

  it('should keep the ARN of a stored log group of another Region', async () => {
    // Arrange
    const logGroupArn = `arn:aws:logs:eu-west-1:${TEST_ACCOUNT_ID}:log-group:${LOG_GROUP}:*`;
    test.mocks.sfn.on(DescribeStateMachineCommand).resolves({
      ...STORED,
      loggingConfiguration: {
        level: 'ALL',
        includeExecutionData: false,
        destinations: [{ cloudWatchLogsLogGroup: { logGroupArn } }],
      },
    });

    // Act
    await updateStateMachine(test.context, 'orders', { logging: FULL_LOGGING });

    // Assert
    expect(sentUpdate()?.loggingConfiguration?.destinations).toEqual([
      { cloudWatchLogsLogGroup: { logGroupArn } },
    ]);
  });

  it.each([
    ['another content', '{"StartAt":"B","States":{}}'],
    ['only another layout', '{"StartAt":"A","States":{}}'],
  ])(
    'should refuse a definition with %s when the stored one changed elsewhere',
    async (_case, definition) => {
      // Arrange
      const loaded = { definition: '{"StartAt": "A", "States": {}}' };
      test.mocks.sfn
        .on(DescribeStateMachineCommand)
        .resolves({ ...STORED, definition: '{"StartAt":"Elsewhere","States":{}}' });

      // Act and assert
      await expect(
        updateStateMachine(test.context, 'orders', { definition, loaded }),
      ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(sentUpdate()).toBeUndefined();
    },
  );

  it('should save another setting over a definition that changed elsewhere', async () => {
    // Act
    await updateStateMachine(test.context, 'orders', {
      isTracingEnabled: true,
      loaded: { definition: 'older' },
    });

    // Assert
    expect(sentUpdate()).toEqual({
      stateMachineArn: TEST_MACHINE_ARN,
      tracingConfiguration: { enabled: true },
    });
  });
});

describe('setStateMachineTags', () => {
  it('should remove and set only what the user changed', async () => {
    // Arrange
    test.mocks.sfn.on(ListTagsForResourceCommand).resolves({
      tags: [
        { key: 'team', value: 'web' },
        { key: 'elsewhere', value: '1' },
      ],
    });

    // Act
    await setStateMachineTags(test.context, 'orders', {
      tags: { stage: 'dev' },
      loaded: { team: 'web' },
    });

    // Assert
    expect(test.mocks.sfn.commandCalls(UntagResourceCommand)[0]?.args[0].input.tagKeys).toEqual([
      'team',
    ]);
    expect(test.mocks.sfn.commandCalls(TagResourceCommand)[0]?.args[0].input.tags).toEqual([
      { key: 'stage', value: 'dev' },
    ]);
  });
});

describe('validateDefinition', () => {
  it('should keep where an unclosed object starts, without the definition', async () => {
    // Arrange
    const source = (column: number) =>
      `[Source: (String)"{ "A": [1] "; line: 1, column: ${column}]`;
    test.mocks.sfn.on(ValidateStateMachineDefinitionCommand).resolves({
      result: 'FAIL',
      diagnostics: [
        {
          severity: 'ERROR',
          code: 'INVALID_JSON_DESCRIPTION',
          message: `Unexpected end-of-input (start marker at ${source(1)})\n at ${source(12)}`,
          location: source(12),
        },
      ],
      truncated: false,
    });

    // Act
    const { diagnostics } = await validateDefinition(test.context, '{', 'STANDARD');

    // Assert
    expect(diagnostics).toEqual([
      expect.objectContaining({
        message: 'Unexpected end-of-input (start marker at line 1, column 1)',
        line: 1,
        column: 12,
      }),
    ]);
  });

  it('should give the pointer of a finding, and the line and column of broken JSON', async () => {
    // Arrange
    const source = '[Source: (String)"{\n "StartAt" "A"\n}"; line: 2, column: 13]';
    test.mocks.sfn.on(ValidateStateMachineDefinitionCommand).resolves({
      result: 'FAIL',
      diagnostics: [
        {
          severity: 'ERROR',
          code: 'MISSING_TRANSITION_TARGET',
          message: "Missing 'Next' target: B",
          location: '/States/A/Next',
        },
        {
          severity: 'ERROR',
          code: 'INVALID_JSON_DESCRIPTION',
          message: `Unexpected character ('"' (code 34)): was expecting a colon\n at ${source}`,
          location: source,
        },
      ],
      truncated: false,
    });

    // Act
    const validation = await validateDefinition(test.context, '{', 'STANDARD');

    // Assert
    expect(validation).toEqual({
      isValid: false,
      isTruncated: false,
      diagnostics: [
        {
          severity: 'ERROR',
          code: 'MISSING_TRANSITION_TARGET',
          message: "Missing 'Next' target: B",
          location: '/States/A/Next',
          line: null,
          column: null,
        },
        {
          severity: 'ERROR',
          code: 'INVALID_JSON_DESCRIPTION',
          message: `Unexpected character ('"' (code 34)): was expecting a colon`,
          location: null,
          line: 2,
          column: 13,
        },
      ],
    });
  });
});
