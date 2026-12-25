import {
  DescribeRuleCommand,
  EventBridgeClient,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
} from '@aws-sdk/client-eventbridge';
import { SNSClient } from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from './eventbridge-test-context.js';
import { createEventBridgeRoutes } from './routes.js';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const RULE_ARN = 'arn:aws:events:us-east-1:000000000000:rule/orders-bus/order-created';

const eventBridgeMock = mockClient(EventBridgeClient);
const routes = createEventBridgeRoutes(createTestContext());

function notFoundError(): Error {
  const error = new Error('Rule does not exist.');
  error.name = 'ResourceNotFoundException';
  return error;
}

function sendJson(method: string, path: string, body: unknown): [string, RequestInit] {
  return [
    path,
    { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  ];
}

function postJson(path: string, body: unknown): [string, RequestInit] {
  return sendJson('POST', path, body);
}

const validRule = {
  name: 'order-created',
  state: 'ENABLED',
  eventPattern: '{"source":["orders"]}',
  targets: [{ arn: QUEUE_ARN }],
};

describe('EventBridge routes', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
  });

  it('should refuse to delete the default bus without calling the emulator', async () => {
    // Act
    const response = await routes.request('/buses/default', { method: 'DELETE' });

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'ValidationException', message: "The default event bus can't be deleted." },
    });
    expect(eventBridgeMock.calls()).toHaveLength(0);
  });

  it('should create a valid rule on the bus from the path', async () => {
    // Arrange
    const topicRule = { ...validRule, targets: [{ arn: 'arn:aws:sns:us-east-1:000000000000:t' }] };
    mockClient(SNSClient);
    eventBridgeMock.on(DescribeRuleCommand).rejects(notFoundError());
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventBridgeMock.on(PutTargetsCommand).resolves({ FailedEntryCount: 0 });

    // Act
    const response = await routes.request(...postJson('/buses/orders-bus/rules', topicRule));

    // Assert
    expect(response.status).toBe(201);
    expect(eventBridgeMock.commandCalls(PutRuleCommand)[0]?.args[0].input).toMatchObject({
      Name: 'order-created',
      EventBusName: 'orders-bus',
      EventPattern: validRule.eventPattern,
    });
  });

  it.each([
    ['both a pattern and a schedule', { ...validRule, scheduleExpression: 'rate(5 minutes)' }],
    ['neither a pattern nor a schedule', { ...validRule, eventPattern: undefined }],
    ['a pattern that is not a JSON object', { ...validRule, eventPattern: '["orders"]' }],
    ['no targets', { ...validRule, targets: [] }],
    [
      'six targets',
      { ...validRule, targets: Array.from({ length: 6 }, () => ({ arn: QUEUE_ARN })) },
    ],
    [
      'a FIFO queue target without a message group ID',
      { ...validRule, targets: [{ arn: `${QUEUE_ARN}.fifo` }] },
    ],
    [
      'an event bus target without a role',
      { ...validRule, targets: [{ arn: 'arn:aws:events:us-east-1:000000000000:event-bus/x' }] },
    ],
    ['a target ID with spaces', { ...validRule, targets: [{ id: 'bad id', arn: QUEUE_ARN }] }],
    [
      'two targets with the same ID',
      {
        ...validRule,
        targets: [
          { id: 'T', arn: QUEUE_ARN },
          { id: 'T', arn: QUEUE_ARN },
        ],
      },
    ],
  ])('should reject a rule with %s', async (_case, body) => {
    // Act
    const response = await routes.request(...postJson('/buses/default/rules', body));

    // Assert
    expect(response.status).toBe(400);
    expect(eventBridgeMock.calls()).toHaveLength(0);
  });

  it.each([
    ['no targets', []],
    [
      'a target without the role it needs',
      [{ Id: 'one', Arn: 'arn:aws:kinesis:us-east-1:000000000000:stream/orders' }],
    ],
    ['a FIFO queue without a message group', [{ Id: 'one', Arn: `${QUEUE_ARN}.fifo` }]],
  ])('should save another setting of a stored rule with %s', async (_case, targets) => {
    // Arrange
    eventBridgeMock.on(DescribeRuleCommand).resolves({
      Arn: RULE_ARN,
      State: 'ENABLED',
      EventPattern: validRule.eventPattern,
    });
    eventBridgeMock.on(ListTargetsByRuleCommand).resolves({ Targets: targets });
    eventBridgeMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    const loaded = {
      state: 'ENABLED',
      eventPattern: validRule.eventPattern,
      targets: targets.map(({ Id, Arn }) => ({ id: Id, arn: Arn })),
    };

    // Act
    const response = await routes.request(
      ...sendJson('PUT', '/buses/orders-bus/rules/order-created', {
        ...loaded,
        description: 'New',
        loaded,
      }),
    );

    // Assert
    expect(response.status).toBe(200);
    expect(eventBridgeMock.commandCalls(PutRuleCommand)[0]?.args[0].input).toMatchObject({
      Description: 'New',
    });
    expect(eventBridgeMock.commandCalls(PutTargetsCommand)).toHaveLength(0);
  });

  it('should reject a schedule rule on a custom bus before calling the emulator', async () => {
    // Arrange
    const scheduleRule = {
      ...validRule,
      eventPattern: undefined,
      scheduleExpression: 'rate(5 minutes)',
    };

    // Act
    const response = await routes.request(...postJson('/buses/orders-bus/rules', scheduleRule));

    // Assert
    expect(response.status).toBe(400);
    expect(eventBridgeMock.calls()).toHaveLength(0);
  });

  it('should reject more than ten event entries', async () => {
    // Arrange
    const entry = {
      eventBusName: 'default',
      source: 'orders',
      detailType: 'Created',
      detail: '{}',
    };

    // Act
    const response = await routes.request(
      ...postJson('/events', { entries: Array.from({ length: 11 }, () => entry) }),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(eventBridgeMock.calls()).toHaveLength(0);
  });

  it('should reject events with a reserved aws. source', async () => {
    // Act
    const response = await routes.request(
      ...postJson('/events', {
        entries: [{ eventBusName: 'default', source: 'aws.s3', detailType: 'X', detail: '{}' }],
      }),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(eventBridgeMock.calls()).toHaveLength(0);
  });
});
