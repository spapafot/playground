import {
  CloudWatchLogsClient,
  CreateDeliveryCommand,
  CreateLogGroupCommand,
  DeleteDeliveryCommand,
  DeleteDeliveryDestinationCommand,
  DeleteDeliverySourceCommand,
  DescribeDeliveriesCommand,
  DescribeDeliveryDestinationsCommand,
  DescribeDeliverySourcesCommand,
  PutDeliveryDestinationCommand,
  PutDeliverySourceCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import { getBusLogging, setBusLogDelivery } from './bus-logging.js';

const BUS_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:event-bus/orders.bus`;
const LOG_GROUP_ARN = `arn:aws:logs:${REGION}:${ACCOUNT_ID}:log-group:/aws/vendedlogs/events/orders`;
const DESTINATION_ARN_PREFIX = `arn:aws:logs:${REGION}:${ACCOUNT_ID}:delivery-destination:`;
const DELIVERY_NAME_PATTERN = /^EventBusLogs-orders-bus-[0-9a-f]{8}$/;

const logsMock = mockClient(CloudWatchLogsClient);
const context = createTestContext();

/** A delivery from the bus to the log group, under the given name. */
function mockDelivery(name: string): void {
  const destinationArn = `${DESTINATION_ARN_PREFIX}${name}`;
  logsMock.on(DescribeDeliverySourcesCommand).resolves({
    deliverySources: [
      { name: 'other', resourceArns: ['arn:other'] },
      { name, resourceArns: [BUS_ARN], logType: 'INFO_LOGS' },
    ],
  });
  logsMock.on(DescribeDeliveriesCommand).resolves({
    deliveries: [
      {
        id: 'delivery-1',
        deliverySourceName: name,
        deliveryDestinationArn: destinationArn,
        deliveryDestinationType: 'CWL',
      },
    ],
  });
  logsMock.on(DescribeDeliveryDestinationsCommand).resolves({
    deliveryDestinations: [
      {
        name,
        arn: destinationArn,
        deliveryDestinationConfiguration: { destinationResourceArn: LOG_GROUP_ARN },
      },
    ],
  });
}

describe('event bus logging', () => {
  beforeEach(() => {
    logsMock.reset();
    logsMock.on(DescribeDeliverySourcesCommand).resolves({ deliverySources: [] });
    logsMock.on(CreateLogGroupCommand).resolves({});
    logsMock.on(PutDeliverySourceCommand).resolves({});
    logsMock
      .on(PutDeliveryDestinationCommand)
      .resolves({ deliveryDestination: { arn: 'arn:destination' } });
    logsMock.on(CreateDeliveryCommand).resolves({});
    logsMock.on(DeleteDeliveryCommand).resolves({});
    logsMock.on(DeleteDeliverySourceCommand).resolves({});
    logsMock.on(DeleteDeliveryDestinationCommand).resolves({});
  });

  it('should read the level and the log group that receives the records', async () => {
    // Arrange
    mockDelivery('mine');

    // Act
    const logging = await getBusLogging(context, BUS_ARN, { Level: 'INFO', IncludeDetail: 'FULL' });

    // Assert
    expect(logging).toEqual({
      level: 'INFO',
      includesDetail: true,
      logGroupName: '/aws/vendedlogs/events/orders',
    });
  });

  it('should report no logging without asking CloudWatch Logs when the level is off', async () => {
    expect(await getBusLogging(context, BUS_ARN, { Level: 'OFF' })).toBeNull();
    expect(logsMock.calls()).toHaveLength(0);
  });

  it('should connect the bus to the log group with a valid delivery name', async () => {
    // Act
    await setBusLogDelivery(context, BUS_ARN, {
      level: 'ERROR',
      includesDetail: false,
      logGroupName: '/aws/vendedlogs/events/orders',
    });

    // Assert
    expect(logsMock.commandCalls(PutDeliverySourceCommand)[0]?.args[0].input).toEqual({
      name: expect.stringMatching(DELIVERY_NAME_PATTERN) as string,
      resourceArn: BUS_ARN,
      logType: 'ERROR_LOGS',
    });
    expect(logsMock.commandCalls(PutDeliveryDestinationCommand)[0]?.args[0].input).toMatchObject({
      deliveryDestinationConfiguration: { destinationResourceArn: LOG_GROUP_ARN },
    });
    expect(logsMock.commandCalls(CreateDeliveryCommand)[0]?.args[0].input).toMatchObject({
      deliveryDestinationArn: 'arn:destination',
    });
  });

  it('should leave the delivery alone when nothing about it changes', async () => {
    mockDelivery('EventBusLogs-orders-bus-12345678');

    await setBusLogDelivery(context, BUS_ARN, {
      level: 'TRACE',
      includesDetail: false,
      logGroupName: '/aws/vendedlogs/events/orders',
    });

    expect(logsMock.commandCalls(DeleteDeliveryCommand)).toHaveLength(0);
    expect(logsMock.commandCalls(CreateDeliveryCommand)).toHaveLength(0);
  });

  it('should remove its own source and destination, but not those with another name', async () => {
    // Act
    mockDelivery('EventBusLogs-orders-bus-12345678');
    await setBusLogDelivery(context, BUS_ARN, undefined);
    mockDelivery('made-by-hand');
    await setBusLogDelivery(context, BUS_ARN, undefined);

    // Assert
    expect(logsMock.commandCalls(DeleteDeliveryCommand)).toHaveLength(2);
    expect(logsMock.commandCalls(DeleteDeliverySourceCommand)).toHaveLength(1);
    expect(logsMock.commandCalls(DeleteDeliveryDestinationCommand)).toHaveLength(1);
  });
});
