import { CreateRoleCommand, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import {
  CreateStateMachineAliasCommand,
  CreateStateMachineCommand,
  DeleteStateMachineCommand,
  DescribeStateMachineCommand,
  StartExecutionCommand,
} from '@aws-sdk/client-sfn';
import { beforeEach, describe, expect, it } from 'vitest';
import { createStepFunctionsRoutes } from './routes.js';
import {
  awsError,
  createTestContext,
  TEST_MACHINE_ARN,
  TEST_ROLE_ARN,
} from './stepfunctions-test-context.js';

const VALID_CREATE = {
  name: 'orders',
  type: 'STANDARD',
  definition: '{}',
  roleArn: TEST_ROLE_ARN,
  logging: { level: 'OFF', includesExecutionData: false, logGroupName: null },
  isTracingEnabled: false,
  kmsKeyId: null,
};

let test: ReturnType<typeof createTestContext>;
let routes: ReturnType<typeof createStepFunctionsRoutes>;

beforeEach(() => {
  test = createTestContext();
  routes = createStepFunctionsRoutes(test.context);
});

function post(path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    routes.request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('Step Functions routes', () => {
  it('should create a state machine and answer 201', async () => {
    // Arrange
    test.mocks.sfn.on(DescribeStateMachineCommand).rejects(awsError('StateMachineDoesNotExist'));
    test.mocks.sfn.on(CreateStateMachineCommand).resolves({ stateMachineArn: TEST_MACHINE_ARN });

    // Act
    const response = await post('/state-machines', VALID_CREATE);

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      stateMachine: { name: 'orders', arn: TEST_MACHINE_ARN },
    });
  });

  it.each([
    ['a name with a blank', { name: 'my orders' }],
    ['a role that is no ARN', { roleArn: 'orders-role' }],
    ['a log level without a log group', { logging: { ...VALID_CREATE.logging, level: 'ALL' } }],
    ['a tag of AWS', { tags: { 'aws:x': '1' } }],
  ])('should refuse to create a state machine with %s', async (_case, change) => {
    // Act
    const response = await post('/state-machines', { ...VALID_CREATE, ...change });

    // Assert
    expect(response.status).toBe(400);
    expect(test.mocks.sfn.commandCalls(CreateStateMachineCommand)).toHaveLength(0);
  });

  it('should refuse a name that would address another resource', async () => {
    expect((await routes.request('/state-machines/orders%3A1')).status).toBe(400);
  });

  it('should delete a state machine whose name only the CLI takes', async () => {
    // Act
    const response = await routes.request('/state-machines/orders(v1)%2B%C3%A9', {
      method: 'DELETE',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(test.mocks.sfn.commandCalls(DeleteStateMachineCommand)[0]?.args[0].input).toEqual({
      stateMachineArn: `${TEST_MACHINE_ARN}(v1)+é`,
    });
  });

  it('should start an execution of a version', async () => {
    // Arrange
    test.mocks.sfn.on(StartExecutionCommand).resolves({ executionArn: 'a:b:first' });

    // Act
    const response = await post('/state-machines/orders/executions', {
      input: '{"a":1}',
      qualifier: '2',
    });

    // Assert
    expect(await response.json()).toEqual({ execution: { name: 'first', arn: 'a:b:first' } });
    expect(test.mocks.sfn.commandCalls(StartExecutionCommand)[0]?.args[0].input).toEqual({
      stateMachineArn: `${TEST_MACHINE_ARN}:2`,
      name: undefined,
      input: '{"a":1}',
    });
  });

  it.each([
    ['weights that do not add up', 'live', [{ version: '1', weight: 50 }]],
    [
      'the same version twice',
      'live',
      [
        { version: '1', weight: 50 },
        { version: '1', weight: 50 },
      ],
    ],
    ['a name of only numbers', '12', [{ version: '1', weight: 100 }]],
  ])('should refuse an alias with %s', async (_case, name, aliasRoutes) => {
    // Act
    const response = await post('/state-machines/orders/aliases', { name, routes: aliasRoutes });

    // Assert
    expect(response.status).toBe(400);
    expect(test.mocks.sfn.commandCalls(CreateStateMachineAliasCommand)).toHaveLength(0);
  });

  it('should make an execution role with the permissions of the definition', async () => {
    // Arrange
    test.mocks.iam.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'orders-role',
        Arn: TEST_ROLE_ARN,
        Path: '/',
        RoleId: 'id',
        CreateDate: undefined,
      },
    });
    const definition = JSON.stringify({
      States: {
        A: {
          Type: 'Task',
          Resource: 'arn:aws:states:::sqs:sendMessage',
          Parameters: { QueueUrl: 'https://localhost/000000000000/jobs' },
        },
      },
    });

    // Act
    const response = await post('/service-roles', {
      roleName: 'orders-role',
      stateMachineName: 'orders',
      definition,
      features: ['tracing'],
    });

    // Assert
    expect(response.status).toBe(201);
    const policy = test.mocks.iam.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(
      (
        JSON.parse(policy?.PolicyDocument ?? '{}') as { Statement: Array<{ Action: string[] }> }
      ).Statement.map(({ Action }) => Action[0]),
    ).toEqual(['sqs:SendMessage', 'xray:PutTraceSegments']);
  });
});
