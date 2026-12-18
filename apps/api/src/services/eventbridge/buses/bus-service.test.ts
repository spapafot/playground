import {
  CreateEventBusCommand,
  EventBridgeClient,
  ListEventBusesCommand,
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
import { createEventBus, listEventBuses, updateEventBus } from './bus-service.js';

const eventBridgeMock = mockClient(EventBridgeClient);
const sqsMock = mockClient(SQSClient);
const logsMock = mockClient(CloudWatchLogsClient);
const context = createTestContext();
const BUS_ARN = 'arn:aws:events:us-east-1:000000000000:event-bus/orders-bus';
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders-dlq';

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
});
