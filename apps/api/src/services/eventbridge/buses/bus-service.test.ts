import {
  CreateEventBusCommand,
  DescribeEventBusCommand,
  EventBridgeClient,
  ListEventBusesCommand,
  PutPermissionCommand,
  RemovePermissionCommand,
  UpdateEventBusCommand,
} from '@aws-sdk/client-eventbridge';
import {
  CloudWatchLogsClient,
  DescribeDeliverySourcesCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../eventbridge-test-context.js';
import {
  createEventBus,
  deleteEventBusPolicy,
  listEventBuses,
  setEventBusPolicy,
  updateEventBus,
} from './bus-service.js';

const eventBridgeMock = mockClient(EventBridgeClient);
const sqsMock = mockClient(SQSClient);
const logsMock = mockClient(CloudWatchLogsClient);
const context = createTestContext();
const BUS_ARN = 'arn:aws:events:us-east-1:000000000000:event-bus/orders-bus';
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders-dlq';

const storedBus = {
  Name: 'orders-bus',
  Arn: BUS_ARN,
  Description: 'Orders',
  KmsKeyIdentifier: 'alias/orders',
  DeadLetterConfig: { Arn: QUEUE_ARN },
  LogConfig: { Level: 'TRACE' as const, IncludeDetail: 'NONE' as const },
};

describe('EventBridge bus service', () => {
  beforeEach(() => {
    eventBridgeMock.reset();
    sqsMock.reset();
    logsMock.reset();
    logsMock.on(DescribeDeliverySourcesCommand).resolves({ deliverySources: [] });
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
    const eventBuses = await listEventBuses(context);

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

  it('should let the new bus send to its dead-letter queue', async () => {
    // Arrange
    eventBridgeMock.on(CreateEventBusCommand).resolves({ EventBusArn: BUS_ARN });
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: 'https://queue' });
    sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: {} });
    sqsMock.on(SetQueueAttributesCommand).resolves({});

    // Act
    await createEventBus(context, {
      name: 'orders-bus',
      kmsKeyIdentifier: 'alias/orders',
      deadLetterQueueArn: QUEUE_ARN,
    });

    // Assert
    expect(eventBridgeMock.commandCalls(CreateEventBusCommand)[0]?.args[0].input).toMatchObject({
      Name: 'orders-bus',
      KmsKeyIdentifier: 'alias/orders',
      DeadLetterConfig: { Arn: QUEUE_ARN },
    });
    const [call] = sqsMock.commandCalls(SetQueueAttributesCommand);
    expect(JSON.parse(call?.args[0].input.Attributes?.Policy ?? '')).toMatchObject({
      Statement: [
        {
          Principal: { Service: 'events.amazonaws.com' },
          Resource: QUEUE_ARN,
          Condition: { ArnEquals: { 'aws:SourceArn': BUS_ARN } },
        },
      ],
    });
  });

  it('should send empty values for the settings an update clears', async () => {
    // Arrange
    eventBridgeMock.on(DescribeEventBusCommand).resolves(storedBus);
    eventBridgeMock.on(UpdateEventBusCommand).resolves({ Arn: BUS_ARN });

    // Act
    await updateEventBus(context, 'orders-bus', {});

    // Assert
    expect(eventBridgeMock.commandCalls(UpdateEventBusCommand)[0]?.args[0].input).toEqual({
      Name: 'orders-bus',
      Description: '',
      KmsKeyIdentifier: '',
      DeadLetterConfig: {},
      LogConfig: { Level: 'OFF', IncludeDetail: 'NONE' },
    });
  });

  it('should send only the settings that changed since the bus was opened', async () => {
    // Arrange: the key and the dead-letter queue were set after the page was opened
    eventBridgeMock.on(DescribeEventBusCommand).resolves(storedBus);
    eventBridgeMock.on(UpdateEventBusCommand).resolves({ Arn: BUS_ARN });
    const loaded = {
      description: 'Orders',
      logging: { level: 'ERROR' as const, includesDetail: false },
    };

    // Act
    await updateEventBus(
      context,
      'orders-bus',
      { ...loaded, logging: { level: 'ERROR', includesDetail: true } },
      loaded,
    );

    // Assert: the level that somebody else set stays
    expect(eventBridgeMock.commandCalls(UpdateEventBusCommand)[0]?.args[0].input).toEqual({
      Name: 'orders-bus',
      LogConfig: { Level: 'TRACE', IncludeDetail: 'FULL' },
    });
    expect(sqsMock.calls()).toHaveLength(0);
  });

  it('should not switch on again the logs that were switched off elsewhere', async () => {
    // Arrange
    eventBridgeMock
      .on(DescribeEventBusCommand)
      .resolves({ ...storedBus, LogConfig: { Level: 'OFF', IncludeDetail: 'NONE' } });
    const loaded = { logging: { level: 'ERROR' as const, includesDetail: false } };

    // Act
    const update = updateEventBus(
      context,
      'orders-bus',
      { logging: { level: 'ERROR', includesDetail: true } },
      loaded,
    );

    // Assert
    await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(eventBridgeMock.commandCalls(UpdateEventBusCommand)).toHaveLength(0);
  });

  it('should put the settings back when the new queue refuses the access', async () => {
    // Arrange
    eventBridgeMock.on(DescribeEventBusCommand).resolves(storedBus);
    eventBridgeMock.on(UpdateEventBusCommand).resolves({ Arn: BUS_ARN });
    sqsMock.on(GetQueueUrlCommand).rejects(new Error('The queue does not exist.'));

    // Act
    const update = updateEventBus(
      context,
      'orders-bus',
      { deadLetterQueueArn: `${QUEUE_ARN}-missing` },
      { deadLetterQueueArn: QUEUE_ARN },
    );

    // Assert
    await expect(update).rejects.toThrow('The queue does not exist.');
    expect(
      eventBridgeMock.commandCalls(UpdateEventBusCommand).map(({ args }) => args[0].input),
    ).toEqual([
      { Name: 'orders-bus', DeadLetterConfig: { Arn: `${QUEUE_ARN}-missing` } },
      { Name: 'orders-bus', DeadLetterConfig: { Arn: QUEUE_ARN } },
    ]);
  });

  it('should refuse to replace or remove a policy that changed since it was opened', async () => {
    // Arrange
    const opened = '{"Statement":[]}';
    eventBridgeMock
      .on(DescribeEventBusCommand)
      .resolves({ ...storedBus, Policy: '{"Statement":[{"Sid":"elsewhere"}]}' });

    // Act
    const replaced = setEventBusPolicy(context, 'orders-bus', opened, opened);
    const removed = deleteEventBusPolicy(context, 'orders-bus', null);

    // Assert
    await expect(replaced).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    await expect(removed).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(eventBridgeMock.commandCalls(PutPermissionCommand)).toHaveLength(0);
    expect(eventBridgeMock.commandCalls(RemovePermissionCommand)).toHaveLength(0);
  });
});
