import { describe, expect, it } from 'vitest';
import {
  callsFunction,
  type RoleUsage,
  rolePermissions,
  toStatements,
} from './role-permissions.js';

const LAMBDA_PREFIX = 'arn:aws:lambda:us-east-1:000000000000:function:';
const OPTIMIZED = 'arn:aws:states:::';

function usage(states: Record<string, unknown>, changes: Partial<RoleUsage> = {}): RoleUsage {
  return {
    definition: JSON.stringify({ StartAt: 'First', States: states }),
    stateMachineName: 'orders',
    writesLogs: false,
    isTracingEnabled: false,
    kmsKeyId: null,
    region: 'us-east-1',
    accountId: '000000000000',
    ...changes,
  };
}

function statementsOfTask(state: Record<string, unknown>) {
  return toStatements(rolePermissions(usage({ First: { Type: 'Task', ...state } })));
}

describe('rolePermissions', () => {
  it.each([
    ['a name', 'pay'],
    ['a name with a version', 'pay:3'],
    ['a partial ARN', '000000000000:function:pay'],
    ['an ARN with an alias', `${LAMBDA_PREFIX}pay:live`],
  ])('should let the role invoke the function given as %s', (_case, FunctionName) => {
    // Act
    const statements = statementsOfTask({
      Resource: `${OPTIMIZED}lambda:invoke`,
      Parameters: { FunctionName },
    });

    // Assert
    expect(statements).toEqual([
      {
        Effect: 'Allow',
        Action: ['lambda:InvokeFunction'],
        Resource: [`${LAMBDA_PREFIX}pay`, `${LAMBDA_PREFIX}pay:*`],
      },
    ]);
  });

  it('should read a function that is the resource of the task itself', () => {
    expect(statementsOfTask({ Resource: `${LAMBDA_PREFIX}pay` })[0]?.Resource).toEqual([
      `${LAMBDA_PREFIX}pay`,
      `${LAMBDA_PREFIX}pay:*`,
    ]);
  });

  it.each([
    [
      'sqs:sendMessage.waitForTaskToken',
      { QueueUrl: 'https://sqs.us-east-1.amazonaws.com/000000000000/jobs' },
      'sqs:SendMessage',
      ['arn:aws:sqs:us-east-1:000000000000:jobs'],
    ],
    [
      'sns:publish',
      { TopicArn: 'arn:aws:sns:us-east-1:000000000000:news' },
      'sns:Publish',
      ['arn:aws:sns:us-east-1:000000000000:news'],
    ],
    [
      'dynamodb:putItem',
      { TableName: 'orders' },
      'dynamodb:PutItem',
      [
        'arn:aws:dynamodb:us-east-1:000000000000:table/orders',
        'arn:aws:dynamodb:us-east-1:000000000000:table/orders/index/*',
      ],
    ],
    [
      'events:putEvents',
      { Entries: [{ Source: 'a' }, { EventBusName: 'shop' }] },
      'events:PutEvents',
      [
        'arn:aws:events:us-east-1:000000000000:event-bus/default',
        'arn:aws:events:us-east-1:000000000000:event-bus/shop',
      ],
    ],
    [
      'sns:publish',
      { TopicArn: 'news' },
      'sns:Publish',
      ['arn:aws:sns:us-east-1:000000000000:news'],
    ],
    [
      'states:startExecution',
      { StateMachineArn: 'child' },
      'states:StartExecution',
      [
        'arn:aws:states:us-east-1:000000000000:stateMachine:child',
        'arn:aws:states:us-east-1:000000000000:stateMachine:child:*',
      ],
    ],
    [
      'aws-sdk:s3:getObject',
      { Bucket: 'photos', Key: 'a.png' },
      's3:GetObject',
      ['arn:aws:s3:::photos', 'arn:aws:s3:::photos/*'],
    ],
    [
      'aws-sdk:secretsmanager:getSecretValue',
      { SecretId: 'db/login' },
      'secretsmanager:GetSecretValue',
      ['arn:aws:secretsmanager:us-east-1:000000000000:secret:db/login-??????'],
    ],
  ])('should limit %s to its resource', (call, Arguments, action, resources) => {
    expect(statementsOfTask({ Resource: `${OPTIMIZED}${call}`, Arguments })).toEqual([
      { Effect: 'Allow', Action: [action], Resource: resources },
    ]);
  });

  it.each([
    ['a JSONPath value', { 'FunctionName.$': '$.name' }],
    ['a JSONata value', { FunctionName: '{% $states.input.name %}' }],
  ])('should take every resource for %s, which is only known at run time', (_case, Parameters) => {
    expect(
      statementsOfTask({ Resource: `${OPTIMIZED}lambda:invoke`, Parameters })[0]?.Resource,
    ).toEqual(['*']);
  });

  it('should also watch and stop a nested execution that the task waits for', () => {
    // Arrange
    const child = 'arn:aws:states:us-east-1:000000000000:stateMachine:child';

    // Act
    const statements = statementsOfTask({
      Resource: `${OPTIMIZED}states:startExecution.sync:2`,
      Parameters: { StateMachineArn: child },
    });

    // Assert
    expect(statements.map(({ Action }) => Action)).toEqual([
      ['states:StartExecution'],
      ['states:DescribeExecution', 'states:StopExecution'],
      ['events:PutTargets', 'events:PutRule', 'events:DescribeRule'],
    ]);
    expect(statements[1]?.Resource).toEqual([
      'arn:aws:states:us-east-1:000000000000:execution:child:*',
    ]);
  });

  it.each([
    ['aws-sdk:dynamodb:query', ['dynamodb:Query']],
    ['aws-sdk:sfn:describeExecution', ['states:DescribeExecution']],
    ['aws-sdk:cloudwatchlogs:createLogGroup', ['logs:CreateLogGroup']],
    ['aws-sdk:s3:listObjectsV2', ['s3:ListBucket']],
    ['aws-sdk:lambda:invoke.waitForTaskToken', ['lambda:InvokeFunction']],
  ])('should name the IAM action of %s', (call, actions) => {
    expect(statementsOfTask({ Resource: `${OPTIMIZED}${call}` })[0]?.Action).toEqual(actions);
  });

  it('should let a copy in S3 read the source and write the target', () => {
    const copy = (Arguments: Record<string, unknown>) =>
      statementsOfTask({ Resource: `${OPTIMIZED}aws-sdk:s3:copyObject`, Arguments })[0]?.Resource;

    expect(copy({ Bucket: 'new', CopySource: '/old/a.png', Key: 'a.png' })).toEqual([
      'arn:aws:s3:::new',
      'arn:aws:s3:::new/*',
      'arn:aws:s3:::old',
      'arn:aws:s3:::old/*',
    ]);
    expect(copy({ Bucket: 'new', 'CopySource.$': '$.source', Key: 'a.png' })).toEqual(['*']);
  });

  it('should keep a permission that it knows next to the same call in an unknown form', () => {
    // Arrange
    const task = (resource: string) => ({ Type: 'Task', Resource: `${OPTIMIZED}${resource}` });

    // Act
    const permissions = rolePermissions(
      usage({ First: task('aws-sdk:ecs:runTask'), Second: task('ecs:runTask') }),
    );

    // Assert
    expect(permissions.map(({ actions, isGenerated }) => [actions[0], isGenerated])).toEqual([
      ['ecs:RunTask', true],
      ['ecs:RunTask', false],
    ]);
    expect(toStatements(permissions)).toHaveLength(1);
  });

  it('should list a call that it knows no permissions of, without a statement for it', () => {
    // Act
    const permissions = rolePermissions(
      usage({ First: { Type: 'Task', Resource: `${OPTIMIZED}glue:startJobRun.sync` } }),
    );

    // Assert
    expect(permissions).toEqual([
      { service: 'glue', actions: ['glue:StartJobRun'], resources: [], isGenerated: false },
    ]);
    expect(toStatements(permissions)).toEqual([]);
  });

  it('should only take on the role that a task names as its own', () => {
    // Arrange
    const RoleArn = 'arn:aws:iam::000000000000:role/other';

    // Act and assert
    expect(
      statementsOfTask({
        Resource: `${OPTIMIZED}lambda:invoke`,
        Parameters: { FunctionName: 'pay' },
        Credentials: { RoleArn },
      }),
    ).toEqual([{ Effect: 'Allow', Action: ['sts:AssumeRole'], Resource: [RoleArn] }]);
  });

  it('should read the states inside of Parallel and Map states and merge equal actions', () => {
    // Arrange
    const invoke = (FunctionName: string) => ({
      Type: 'Task',
      Resource: `${OPTIMIZED}lambda:invoke`,
      Parameters: { FunctionName },
    });

    // Act
    const permissions = rolePermissions(
      usage({
        First: {
          Type: 'Parallel',
          Branches: [{ States: { Left: invoke('left') } }, { States: { Right: invoke('right') } }],
        },
        Each: { Type: 'Map', ItemProcessor: { States: { Item: invoke('left') } } },
      }),
    );

    // Assert
    expect(permissions).toHaveLength(1);
    expect(permissions[0]?.resources).toEqual([
      `${LAMBDA_PREFIX}left`,
      `${LAMBDA_PREFIX}left:*`,
      `${LAMBDA_PREFIX}right`,
      `${LAMBDA_PREFIX}right:*`,
    ]);
  });

  it('should let a distributed Map start executions of its own state machine', () => {
    // Act
    const statements = toStatements(
      rolePermissions(
        usage({
          Each: {
            Type: 'Map',
            ItemReader: { Resource: `${OPTIMIZED}s3:getObject` },
            ItemProcessor: { ProcessorConfig: { Mode: 'DISTRIBUTED' }, States: {} },
            ResultWriter: {},
          },
        }),
      ),
    );

    // Assert
    expect(statements[0]).toEqual({
      Effect: 'Allow',
      Action: ['states:StartExecution'],
      Resource: ['arn:aws:states:us-east-1:000000000000:stateMachine:orders'],
    });
    expect(statements.flatMap(({ Action }) => Action)).toEqual(
      expect.arrayContaining(['s3:GetObject', 's3:PutObject']),
    );
  });

  it('should add what logging, tracing and a customer managed key need', () => {
    // Act
    const services = rolePermissions(
      usage({}, { writesLogs: true, isTracingEnabled: true, kmsKeyId: 'key-1' }),
    );

    // Assert
    expect(services.map(({ service }) => service)).toEqual([
      'Amazon CloudWatch Logs',
      'AWS X-Ray',
      'AWS KMS',
    ]);
    expect(services[2]?.resources).toEqual(['arn:aws:kms:us-east-1:000000000000:key/key-1']);
  });

  it('should allow every key of the account for an alias, which IAM takes as no resource', () => {
    expect(rolePermissions(usage({}, { kmsKeyId: 'alias/orders' }))[0]?.resources).toEqual([
      'arn:aws:kms:us-east-1:000000000000:key/*',
    ]);
  });

  it('should give no permission for a definition that is no JSON', () => {
    expect(rolePermissions(usage({}, { definition: '{"StartAt"' }))).toEqual([]);
  });
});

describe('callsFunction', () => {
  const account = { region: 'us-east-1', accountId: '000000000000' };
  const calls = (state: Record<string, unknown>) =>
    callsFunction(usage({ First: state }).definition, 'pay', account);
  const invoke = (FunctionName: string) => ({
    Type: 'Task',
    Resource: `${OPTIMIZED}lambda:invoke`,
    Arguments: { FunctionName },
  });

  it('should find a function by its name and its ARN, also inside of a Map', () => {
    expect(calls(invoke('pay'))).toBe(true);
    expect(calls(invoke(`${LAMBDA_PREFIX}pay:live`))).toBe(true);
    expect(calls({ Type: 'Task', Resource: `${LAMBDA_PREFIX}pay` })).toBe(true);
    expect(
      calls({ Type: 'Map', ItemProcessor: { StartAt: 'A', States: { A: invoke('pay') } } }),
    ).toBe(true);
  });

  it('should not take a task that only reads or changes the function for a call', () => {
    const manage = (action: string) => ({
      Type: 'Task',
      Resource: `arn:aws:states:::aws-sdk:lambda:${action}`,
      Arguments: { FunctionName: 'pay' },
    });

    expect(calls(manage('getFunction'))).toBe(false);
    expect(calls(manage('deleteFunction'))).toBe(false);
    expect(calls(manage('invoke'))).toBe(true);
  });

  it('should not take another function or a name of the run time for it', () => {
    expect(calls(invoke('pay-later'))).toBe(false);
    expect(calls(invoke('{% $states.input.name %}'))).toBe(false);
    expect(calls({ Type: 'Pass' })).toBe(false);
  });
});
