import {
  DeleteRuleCommand,
  DescribeRuleCommand,
  EventBridgeClient,
  ListEventBusesCommand,
  ListRulesCommand,
  ListTagsForResourceCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-eventbridge';
import {
  AddPermissionCommand,
  LambdaClient,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
import { SNSClient } from '@aws-sdk/client-sns';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import {
  countAllRules,
  createRule,
  deleteRule,
  toRuleSummary,
  updateRule,
} from './rule-service.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;
const QUEUE_URL = `https://sqs.${REGION}.amazonaws.com/${ACCOUNT_ID}/orders`;
const RULE_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:rule/orders-bus/order-created`;
const FUNCTION_ARN = `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:handler`;

const eventBridgeMock = mockClient(EventBridgeClient);
const sqsMock = mockClient(SQSClient);
const snsMock = mockClient(SNSClient);
const lambdaMock = mockClient(LambdaClient);
const context = createTestContext();

function notFoundError(message: string): Error {
  const error = new Error(message);
  error.name = 'ResourceNotFoundException';
  return error;
}

function sentCommandNames(): string[] {
  return eventBridgeMock.calls().map((call) => call.args[0].constructor.name);
}

describe('toRuleSummary', () => {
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
});

describe('EventBridge rule service', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
    sqsMock.reset();
    snsMock.reset();
    lambdaMock.reset();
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
    const count = await countAllRules(context);

    // Assert
    expect(count).toBe(3);
  });

  it('should refuse to create a rule that already exists instead of overwriting it', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).resolves({ Name: 'order-created' });

    // Act
    const creation = createRule(context, 'orders-bus', {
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
    const created = await createRule(context, 'orders-bus', {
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
    const created = await createRule(context, 'orders-bus', {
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
    const created = await createRule(context, 'orders-bus', {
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
    const created = await createRule(context, 'orders-bus', {
      name: 'order-created',
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:handler` }],
    });

    // Assert
    expect(created).toEqual({ arn: RULE_ARN, targetError: 'Target1: Invalid target' });
  });

  it('should take back the queue statement it added when the targets fail', async () => {
    // Arrange
    const otherStatement = { Sid: 'KeepMe', Effect: 'Allow', Action: 'sqs:SendMessage' };
    const addedStatement = { Sid: 'AWSEvents_orders-bus_order-created_Target1' };
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError('Rule does not exist.'));
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(PutTargetsCommand).resolves({
      FailedEntryCount: 1,
      FailedEntries: [{ TargetId: 'Target1', ErrorMessage: 'Invalid InputTemplate' }],
    });
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: QUEUE_URL });
    sqsMock
      .on(GetQueueAttributesCommand)
      .resolvesOnce({ Attributes: { Policy: JSON.stringify({ Statement: [otherStatement] }) } })
      .resolves({
        Attributes: { Policy: JSON.stringify({ Statement: [otherStatement, addedStatement] }) },
      });
    sqsMock.on(SetQueueAttributesCommand).resolves({});

    // Act
    const created = await createRule(context, 'orders-bus', {
      name: 'order-created',
      state: 'ENABLED',
      eventPattern: '{"source":["orders"]}',
      targets: [{ arn: QUEUE_ARN }],
    });

    // Assert
    expect(created).toEqual({ arn: RULE_ARN, targetError: 'Target1: Invalid InputTemplate' });
    const policies = sqsMock
      .commandCalls(SetQueueAttributesCommand)
      .map((call) => JSON.parse(call.args[0].input.Attributes?.Policy ?? '{}'));
    expect(policies.at(-1)).toEqual({ Statement: [otherStatement] });
  });

  it('should not create a rule when the one to update does not exist', async () => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError('Rule does not exist.'));

    // Act
    const update = updateRule(context, 'orders-bus', 'missing', {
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
    await updateRule(context, 'orders-bus', 'order-created', {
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

  it('should refuse to replace an event pattern that was changed elsewhere', async () => {
    // Arrange
    const opened = {
      state: 'ENABLED' as const,
      eventPattern: '{"source":["orders"]}',
      targets: [],
    };
    eventBridgeMock.on(DescribeRuleCommand).resolves({
      Arn: RULE_ARN,
      State: 'ENABLED',
      EventPattern: '{"source":["orders"],"detail-type":["elsewhere"]}',
    });
    eventBridgeMock.on(ListTargetsByRuleCommand).resolves({ Targets: [] });

    // Act
    const update = updateRule(
      context,
      'orders-bus',
      'order-created',
      { ...opened, eventPattern: '{"source":["stock"]}' },
      opened,
    );

    // Assert
    await expect(update).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      message: expect.stringContaining('The rule order-created changed') as string,
    });
    expect(eventBridgeMock.commandCalls(PutRuleCommand)).toHaveLength(0);
  });

  it('should refuse to replace a schedule that was changed elsewhere', async () => {
    // Arrange: one side changes the minute, the other one the hour
    const opened = {
      state: 'ENABLED' as const,
      scheduleExpression: 'cron(0 2 * * ? *)',
      targets: [],
    };
    eventBridgeMock.on(DescribeRuleCommand).resolves({
      Arn: RULE_ARN,
      State: 'ENABLED',
      ScheduleExpression: 'cron(0 8 * * ? *)',
    });
    eventBridgeMock.on(ListTargetsByRuleCommand).resolves({ Targets: [] });

    // Act
    const update = updateRule(
      context,
      'default',
      'order-created',
      { ...opened, scheduleExpression: 'cron(30 2 * * ? *)' },
      opened,
    );

    // Assert
    await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(eventBridgeMock.commandCalls(PutRuleCommand)).toHaveLength(0);
  });

  it('should save only what changed since the rule was opened', async () => {
    // Arrange
    const opened = {
      description: 'Before',
      state: 'ENABLED' as const,
      eventPattern: '{"source":["orders"]}',
      targets: [{ id: 'Target1', arn: FUNCTION_ARN }],
      tags: { team: 'checkout' },
    };
    eventBridgeMock.on(DescribeRuleCommand).resolves({
      Name: 'order-created',
      Arn: RULE_ARN,
      Description: 'Changed elsewhere',
      State: 'ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS',
      EventPattern: '{"source":["orders"]}',
      ScheduleExpression: 'rate(1 day)',
      RoleArn: 'arn:aws:iam::000000000000:role/rule',
    });
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(ListTargetsByRuleCommand).resolves({
      Targets: [
        { Id: 'Target1', Arn: FUNCTION_ARN, Input: '{"a":1}' },
        { Id: 'Target2', Arn: `${FUNCTION_ARN}-elsewhere` },
      ],
    });
    eventBridgeMock.on(ListTagsForResourceCommand).resolves({
      Tags: [
        { Key: 'team', Value: 'checkout' },
        { Key: 'elsewhere', Value: 'yes' },
        { Key: 'aws:cloudformation:stack-name', Value: 'orders' },
      ],
    });
    eventBridgeMock.on(TagResourceCommand).resolves({});

    // Act
    await updateRule(
      context,
      'orders-bus',
      'order-created',
      { ...opened, eventPattern: '{"source":["stock"]}', tags: { team: 'orders' } },
      opened,
    );

    // Assert
    expect(eventBridgeMock.commandCalls(PutRuleCommand)[0]?.args[0].input).toEqual({
      Name: 'order-created',
      EventBusName: 'orders-bus',
      Description: 'Changed elsewhere',
      State: 'ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS',
      EventPattern: '{"source":["stock"]}',
      ScheduleExpression: 'rate(1 day)',
      RoleArn: 'arn:aws:iam::000000000000:role/rule',
      Tags: undefined,
    });
    expect(eventBridgeMock.commandCalls(PutTargetsCommand)).toHaveLength(0);
    expect(eventBridgeMock.commandCalls(RemoveTargetsCommand)).toHaveLength(0);
    expect(eventBridgeMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(eventBridgeMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual([
      { Key: 'team', Value: 'orders' },
    ]);
  });

  it('should put the rule and its targets back when a target of an update is refused', async () => {
    // Arrange
    const kept = { Id: 'Target1', Arn: FUNCTION_ARN };
    const changed = { Id: 'Target2', Arn: `${FUNCTION_ARN}-changed`, Input: '{"a":1}' };
    const dropped = { Id: 'Target3', Arn: `${FUNCTION_ARN}-dropped` };
    eventBridgeMock.on(DescribeRuleCommand).resolves({
      Name: 'order-created',
      Arn: RULE_ARN,
      Description: 'Before',
      State: 'ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS',
      EventPattern: '{"source":["orders"]}',
      RoleArn: 'arn:aws:iam::000000000000:role/rule',
    });
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(ListTargetsByRuleCommand).resolves({ Targets: [kept, changed, dropped] });
    eventBridgeMock.on(RemoveTargetsCommand).resolves({ FailedEntryCount: 0 });
    eventBridgeMock
      .on(PutTargetsCommand)
      .resolvesOnce({
        FailedEntryCount: 1,
        FailedEntries: [{ TargetId: 'Target4', ErrorMessage: 'refused' }],
      })
      .resolves({ FailedEntryCount: 0 });

    // Act
    const update = updateRule(context, 'orders-bus', 'order-created', {
      description: 'After',
      state: 'DISABLED',
      eventPattern: '{"source":["stock"]}',
      targets: [
        { id: 'Target1', arn: FUNCTION_ARN },
        { id: 'Target2', arn: changed.Arn, input: { type: 'constant', text: '{"a":2}' } },
        { arn: `${FUNCTION_ARN}-new` },
      ],
    });

    // Assert
    await expect(update).rejects.toMatchObject({ message: 'Target4: refused' });
    expect(eventBridgeMock.commandCalls(PutRuleCommand).at(-1)?.args[0].input).toMatchObject({
      Description: 'Before',
      State: 'ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS',
      EventPattern: '{"source":["orders"]}',
      RoleArn: 'arn:aws:iam::000000000000:role/rule',
    });
    // The new target can have been stored before another one was refused
    expect(eventBridgeMock.commandCalls(RemoveTargetsCommand).at(-1)?.args[0].input.Ids).toEqual([
      'Target4',
    ]);
    expect(eventBridgeMock.commandCalls(PutTargetsCommand).at(-1)?.args[0].input.Targets).toEqual([
      changed,
      dropped,
    ]);
    expect(
      lambdaMock
        .commandCalls(RemovePermissionCommand)
        .map(({ args }) => args[0].input.FunctionName),
    ).toContain(`${FUNCTION_ARN}-new`);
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
    await deleteRule(context, 'orders-bus', 'order-created');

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
});
