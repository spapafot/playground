import {
  DeleteRuleCommand,
  DescribeRuleCommand,
  EventBridgeClient,
  ListEventBusesCommand,
  ListRulesCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
  TestEventPatternCommand,
} from '@aws-sdk/client-eventbridge';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { SNSClient } from '@aws-sdk/client-sns';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  assignTargetIds,
  buildSampleEvent,
  createEventBridgeService,
  diffTargets,
  permissionStatementId,
  toRuleSummary,
  toRuleTarget,
} from './eventbridge-service.js';

const ACCOUNT_ID = '000000000000';
const REGION = 'us-east-1';
const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;
const QUEUE_URL = `https://sqs.${REGION}.amazonaws.com/${ACCOUNT_ID}/orders`;
const RULE_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:rule/orders-bus/order-created`;
const FUNCTION_ARN = `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:handler`;

const eventBridgeMock = mockClient(EventBridgeClient);
const sqsMock = mockClient(SQSClient);
const snsMock = mockClient(SNSClient);
const lambdaMock = mockClient(LambdaClient);

const service = createEventBridgeService({
  eventbridge: () => new EventBridgeClient({ region: REGION }),
  sqs: () => new SQSClient({ region: REGION }),
  sns: () => new SNSClient({ region: REGION }),
  lambda: () => new LambdaClient({ region: REGION }),
  getAccountId: async () => ACCOUNT_ID,
  region: REGION,
});

function notFoundError(message: string): Error {
  const error = new Error(message);
  error.name = 'ResourceNotFoundException';
  return error;
}

function sentCommandNames(): string[] {
  return eventBridgeMock.calls().map((call) => call.args[0].constructor.name);
}

describe('mappers', () => {
  it('should label a rule with a schedule as Scheduled and map empty fields to null', () => {
    // Act
    const summary = toRuleSummary({
      Name: 'nightly',
      Arn: `arn:aws:events:${REGION}:${ACCOUNT_ID}:rule/nightly`,
      State: 'DISABLED',
      ScheduleExpression: 'rate(1 day)',
      Description: '',
    });

    // Assert
    expect(summary).toEqual({
      name: 'nightly',
      arn: `arn:aws:events:${REGION}:${ACCOUNT_ID}:rule/nightly`,
      eventBusName: 'default',
      state: 'DISABLED',
      type: 'Scheduled',
      description: null,
      scheduleExpression: 'rate(1 day)',
      eventPattern: null,
      managedBy: null,
    });
  });

  it.each([
    [QUEUE_ARN, 'sqs'],
    [`arn:aws:sns:${REGION}:${ACCOUNT_ID}:alerts`, 'sns'],
    [`arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:handler`, 'lambda'],
    [`arn:aws:events:${REGION}:${ACCOUNT_ID}:event-bus/default`, 'events'],
    [`arn:aws:states:${REGION}:${ACCOUNT_ID}:stateMachine:flow`, 'other'],
  ])('should map the target %s to the kind %s', (arn, kind) => {
    // Act
    const target = toRuleTarget({ Id: 'Target1', Arn: arn });

    // Assert
    expect(target.kind).toBe(kind);
  });

  it('should read the message group ID and role of a target', () => {
    // Act
    const target = toRuleTarget({
      Id: 'Target2',
      Arn: `${QUEUE_ARN}.fifo`,
      SqsParameters: { MessageGroupId: 'group-1' },
      RoleArn: 'arn:aws:iam::000000000000:role/invoke',
    });

    // Assert
    expect(target).toEqual({
      id: 'Target2',
      arn: `${QUEUE_ARN}.fifo`,
      kind: 'sqs',
      sqsMessageGroupId: 'group-1',
      roleArn: 'arn:aws:iam::000000000000:role/invoke',
    });
  });
});

describe('assignTargetIds', () => {
  it('should keep given IDs and number new targets without reusing taken ones', () => {
    // Act
    const targets = assignTargetIds(
      [{ arn: 'a' }, { id: 'Target2', arn: 'b' }, { arn: 'c' }],
      ['Target1'],
    );

    // Assert
    expect(targets.map((target) => target.id)).toEqual(['Target3', 'Target2', 'Target4']);
  });
});

describe('diffTargets', () => {
  it('should put new and changed targets and remove the ones left out', () => {
    // Arrange
    const current = [
      toRuleTarget({ Id: 'Target1', Arn: QUEUE_ARN }),
      toRuleTarget({ Id: 'Target2', Arn: `${QUEUE_ARN}-two` }),
      toRuleTarget({ Id: 'Target3', Arn: `${QUEUE_ARN}-three` }),
    ];

    // Act
    const changes = diffTargets(current, [
      { id: 'Target1', arn: QUEUE_ARN },
      { id: 'Target2', arn: `${QUEUE_ARN}-changed` },
      { arn: `${QUEUE_ARN}-new` },
    ]);

    // Assert
    expect(changes.toRemove).toEqual(['Target3']);
    expect(changes.toPut).toEqual([
      { id: 'Target2', arn: `${QUEUE_ARN}-changed` },
      // Target3 is being removed, so the new target must not take its ID
      { id: 'Target4', arn: `${QUEUE_ARN}-new` },
    ]);
  });
});

describe('buildSampleEvent', () => {
  it('should fill in the envelope fields the sample leaves out', () => {
    // Act
    const event = buildSampleEvent(
      { source: 'orders', detail: { id: 1 } },
      { id: 'event-1', account: ACCOUNT_ID, region: REGION, time: '2026-11-14T08:00:00Z' },
    );

    // Assert
    expect(event).toEqual({
      version: '0',
      id: 'event-1',
      'detail-type': 'MyDetailType',
      source: 'orders',
      account: ACCOUNT_ID,
      time: '2026-11-14T08:00:00Z',
      region: REGION,
      resources: [],
      detail: { id: 1 },
    });
  });
});

describe('permissionStatementId', () => {
  it('should name custom buses in the statement ID so rules on two buses differ', () => {
    // Act
    const ids = [
      permissionStatementId('default', 'rule', 'Target1'),
      permissionStatementId('orders-bus', 'rule', 'Target1'),
    ];

    // Assert
    expect(ids).toEqual(['AWSEvents_rule_Target1', 'AWSEvents_orders-bus_rule_Target1']);
  });
});

describe('EventBridge service', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
    sqsMock.reset();
    snsMock.reset();
    lambdaMock.reset();
  });

  it('should list event buses from every page', async () => {
    // Arrange
    eventBridgeMock
      .on(ListEventBusesCommand)
      .resolvesOnce({ EventBuses: [{ Name: 'default', Arn: 'arn:default' }], NextToken: 'next' })
      .resolvesOnce({
        EventBuses: [
          { Name: 'orders-bus', Arn: 'arn:orders', CreationTime: new Date('2026-11-14T08:00:00Z') },
        ],
      });

    // Act
    const eventBuses = await service.listEventBuses();

    // Assert
    expect(eventBuses).toEqual([
      { name: 'default', arn: 'arn:default', description: null, createdAt: null, isDefault: true },
      {
        name: 'orders-bus',
        arn: 'arn:orders',
        description: null,
        createdAt: '2026-11-14T08:00:00.000Z',
        isDefault: false,
      },
    ]);
    expect(eventBridgeMock.commandCalls(ListEventBusesCommand)[1]?.args[0].input.NextToken).toBe(
      'next',
    );
  });

  it('should count the rules of every bus across pages', async () => {
    // Arrange
    eventBridgeMock.on(ListEventBusesCommand).resolves({
      EventBuses: [{ Name: 'default' }, { Name: 'orders-bus' }],
    });
    eventBridgeMock
      .on(ListRulesCommand, { EventBusName: 'default' })
      .resolvesOnce({ Rules: [{ Name: 'a' }], NextToken: 'next' })
      .resolvesOnce({ Rules: [{ Name: 'b' }] });
    eventBridgeMock.on(ListRulesCommand, { EventBusName: 'orders-bus' }).resolves({
      Rules: [{ Name: 'c' }],
    });

    // Act
    const count = await service.countAllRules();

    // Assert
    expect(count).toBe(3);
  });

  it('should refuse to create a rule that already exists instead of overwriting it', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).resolves({ Name: 'order-created' });

    // Act
    const creation = service.createRule('orders-bus', {
      name: 'order-created',
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: QUEUE_ARN }],
    });

    // Assert
    await expect(creation).rejects.toMatchObject({
      name: 'ResourceAlreadyExistsException',
      message: 'Rule order-created already exists on event bus orders-bus.',
    });
    expect(eventBridgeMock.commandCalls(PutRuleCommand)).toHaveLength(0);
  });

  it('should grant the queue access and add targets with generated IDs on create', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError('Rule does not exist.'));
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(PutTargetsCommand).resolves({ FailedEntryCount: 0 });
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: QUEUE_URL });
    sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: {} });
    sqsMock.on(SetQueueAttributesCommand).resolves({});

    // Act
    const created = await service.createRule('orders-bus', {
      name: 'order-created',
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: QUEUE_ARN }],
      tags: { team: 'checkout' },
    });

    // Assert
    expect(created).toEqual({ arn: RULE_ARN, targetError: null });
    expect(eventBridgeMock.commandCalls(PutRuleCommand)[0]?.args[0].input).toMatchObject({
      Name: 'order-created',
      EventBusName: 'orders-bus',
      EventPattern: '{"source":["orders"]}',
      Tags: [{ Key: 'team', Value: 'checkout' }],
    });
    expect(eventBridgeMock.commandCalls(PutTargetsCommand)[0]?.args[0].input.Targets).toEqual([
      { Id: 'Target1', Arn: QUEUE_ARN },
    ]);
    const policy = JSON.parse(
      sqsMock.commandCalls(SetQueueAttributesCommand)[0]?.args[0].input.Attributes?.Policy ?? '',
    );
    expect(policy.Statement).toEqual([
      {
        Sid: 'AWSEvents_orders-bus_order-created_Target1',
        Effect: 'Allow',
        Principal: { Service: 'events.amazonaws.com' },
        Action: 'sqs:SendMessage',
        Resource: QUEUE_ARN,
        Condition: { ArnEquals: { 'aws:SourceArn': RULE_ARN } },
      },
    ]);
  });

  it('should let the rule invoke a Lambda function target before adding it', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError('Rule does not exist.'));
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(PutTargetsCommand).resolves({ FailedEntryCount: 0 });
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    const created = await service.createRule('orders-bus', {
      name: 'order-created',
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: FUNCTION_ARN }],
    });

    // Assert
    expect(created).toEqual({ arn: RULE_ARN, targetError: null });
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_ARN,
      StatementId: 'AWSEvents_orders-bus_order-created_Target1',
      Action: 'lambda:InvokeFunction',
      Principal: 'events.amazonaws.com',
      SourceArn: RULE_ARN,
    });
    expect(eventBridgeMock.commandCalls(PutTargetsCommand)[0]?.args[0].input.Targets).toEqual([
      { Id: 'Target1', Arn: FUNCTION_ARN },
    ]);
    expect(sqsMock.calls()).toHaveLength(0);
    expect(snsMock.calls()).toHaveLength(0);
  });

  it('should report a missing function as a target error and add no targets', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError('Rule does not exist.'));
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    lambdaMock
      .on(AddPermissionCommand)
      .rejects(notFoundError(`Function not found: ${FUNCTION_ARN}`));

    // Act
    const created = await service.createRule('orders-bus', {
      name: 'order-created',
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: FUNCTION_ARN }],
    });

    // Assert
    expect(created).toEqual({
      arn: RULE_ARN,
      targetError: `Function not found: ${FUNCTION_ARN}`,
    });
    expect(eventBridgeMock.commandCalls(PutTargetsCommand)).toHaveLength(0);
  });

  it('should report failed targets without failing the created rule', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError('Rule does not exist.'));
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(PutTargetsCommand).resolves({
      FailedEntryCount: 1,
      FailedEntries: [{ TargetId: 'Target1', ErrorMessage: 'Invalid target' }],
    });

    // Act
    const created = await service.createRule('orders-bus', {
      name: 'order-created',
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:handler` }],
    });

    // Assert
    expect(created).toEqual({ arn: RULE_ARN, targetError: 'Target1: Invalid target' });
  });

  it('should not create a rule when the one to update does not exist', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError('Rule does not exist.'));

    // Act
    const update = service.updateRule('orders-bus', 'missing', {
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: QUEUE_ARN }],
    });

    // Assert
    await expect(update).rejects.toMatchObject({ name: 'ResourceNotFoundException' });
    expect(eventBridgeMock.commandCalls(PutRuleCommand)).toHaveLength(0);
  });

  it('should remove dropped targets and put only changed ones on update', async () => {
    // Arrange
    const lambdaArn = `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:handler`;
    eventBridgeMock.on(DescribeRuleCommand).resolves({ Name: 'order-created' });
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(ListTargetsByRuleCommand).resolves({
      Targets: [
        { Id: 'Target1', Arn: lambdaArn },
        { Id: 'Target2', Arn: `${lambdaArn}-old` },
      ],
    });
    eventBridgeMock.on(RemoveTargetsCommand).resolves({ FailedEntryCount: 0 });
    eventBridgeMock.on(PutTargetsCommand).resolves({ FailedEntryCount: 0 });

    // Act
    await service.updateRule('orders-bus', 'order-created', {
      state: 'DISABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ id: 'Target1', arn: lambdaArn }, { arn: `${lambdaArn}-new` }],
    });

    // Assert
    expect(eventBridgeMock.commandCalls(PutRuleCommand)[0]?.args[0].input).toMatchObject({
      State: 'DISABLED',
      Description: '',
    });
    expect(eventBridgeMock.commandCalls(RemoveTargetsCommand)[0]?.args[0].input.Ids).toEqual([
      'Target2',
    ]);
    expect(eventBridgeMock.commandCalls(PutTargetsCommand)[0]?.args[0].input.Targets).toEqual([
      { Id: 'Target3', Arn: `${lambdaArn}-new` },
    ]);
    // The kept target already has its statement, so only the new one is granted
    expect(lambdaMock.commandCalls(AddPermissionCommand).map((call) => call.args[0].input)).toEqual(
      [
        expect.objectContaining({
          FunctionName: `${lambdaArn}-new`,
          StatementId: 'AWSEvents_orders-bus_order-created_Target3',
          SourceArn: RULE_ARN,
        }),
      ],
    );
  });

  it('should remove every target before it deletes a rule', async () => {
    // Arrange
    eventBridgeMock
      .on(ListTargetsByRuleCommand)
      .resolvesOnce({ Targets: [{ Id: 'Target1', Arn: QUEUE_ARN }], NextToken: 'next' })
      .resolvesOnce({ Targets: [{ Id: 'Target2', Arn: QUEUE_ARN }] });
    eventBridgeMock.on(RemoveTargetsCommand).resolves({ FailedEntryCount: 0 });
    eventBridgeMock.on(DeleteRuleCommand).resolves({});

    // Act
    await service.deleteRule('orders-bus', 'order-created');

    // Assert
    expect(sentCommandNames()).toEqual([
      'ListTargetsByRuleCommand',
      'ListTargetsByRuleCommand',
      'RemoveTargetsCommand',
      'DeleteRuleCommand',
    ]);
    expect(eventBridgeMock.commandCalls(RemoveTargetsCommand)[0]?.args[0].input.Ids).toEqual([
      'Target1',
      'Target2',
    ]);
  });

  it('should test a pattern against a sample event with the full envelope', async () => {
    // Arrange
    eventBridgeMock.on(TestEventPatternCommand).resolves({ Result: true });

    // Act
    const matches = await service.testEventPattern('{"source":["orders"]}', { source: 'orders' });

    // Assert
    expect(matches).toBe(true);
    const event = JSON.parse(
      eventBridgeMock.commandCalls(TestEventPatternCommand)[0]?.args[0].input.Event ?? '',
    );
    expect(event).toMatchObject({
      source: 'orders',
      account: ACCOUNT_ID,
      region: REGION,
      'detail-type': 'MyDetailType',
      resources: [],
      detail: {},
    });
    expect(typeof event.id).toBe('string');
    expect(typeof event.time).toBe('string');
  });
});
