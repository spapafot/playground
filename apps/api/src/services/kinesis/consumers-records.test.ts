import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  DeleteResourcePolicyCommand,
  DeregisterStreamConsumerCommand,
  DescribeStreamSummaryCommand,
  GetRecordsCommand,
  GetResourcePolicyCommand,
  GetShardIteratorCommand,
  KinesisClient,
  ListShardsCommand,
  ListStreamConsumersCommand,
  PutResourcePolicyCommand,
  RegisterStreamConsumerCommand,
  type StreamDescriptionSummary,
} from '@aws-sdk/client-kinesis';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, kinesisError, STREAM_ARN } from './test-routes.js';

const kinesisMock = mockClient(KinesisClient);
const cloudwatchMock = mockClient(CloudWatchClient);
const send = createTestRoutes();
const CONSUMER_ID = 'billing:1700000000';
const CONSUMER_ARN = `${STREAM_ARN}/consumer/${CONSUMER_ID}`;
const POLICY = '{"Version":"2012-10-17","Statement":[]}';

beforeEach(() => {
  kinesisMock.reset();
  cloudwatchMock.reset();
  kinesisMock.on(DescribeStreamSummaryCommand).resolves({
    StreamDescriptionSummary: {
      StreamName: 'orders',
      StreamARN: STREAM_ARN,
    } as StreamDescriptionSummary,
  });
});

describe('consumers', () => {
  it('should list the consumers of every page with their policies', async () => {
    // Arrange
    kinesisMock
      .on(ListStreamConsumersCommand, { NextToken: undefined })
      .resolves({
        Consumers: [
          {
            ConsumerName: 'billing',
            ConsumerARN: CONSUMER_ARN,
            ConsumerStatus: 'ACTIVE',
            ConsumerCreationTimestamp: new Date('2026-12-01T10:00:00Z'),
          },
        ],
        NextToken: 'more',
      })
      .on(ListStreamConsumersCommand, { NextToken: 'more' })
      .resolves({
        Consumers: [
          {
            ConsumerName: 'search',
            ConsumerARN: 'arn:search',
            ConsumerStatus: 'CREATING',
            ConsumerCreationTimestamp: undefined,
          },
        ],
      })
      .on(GetResourcePolicyCommand, { ResourceARN: CONSUMER_ARN })
      .resolves({ Policy: POLICY })
      .on(GetResourcePolicyCommand, { ResourceARN: 'arn:search' })
      .resolves({ Policy: '{}' });

    // Act
    const { body } = await send('GET', '/streams/orders/consumers');

    // Assert
    expect(body.consumers).toEqual([
      {
        name: 'billing',
        arn: CONSUMER_ARN,
        status: 'ACTIVE',
        createdAt: '2026-12-01T10:00:00.000Z',
        hasSharingPolicy: true,
      },
      {
        name: 'search',
        arn: 'arn:search',
        status: 'CREATING',
        createdAt: null,
        hasSharingPolicy: false,
      },
    ]);
  });

  it('should register and deregister a consumer', async () => {
    // Arrange
    kinesisMock.on(RegisterStreamConsumerCommand).resolves({});
    kinesisMock.on(DeregisterStreamConsumerCommand).resolves({});

    // Act
    const registered = await send('POST', '/streams/orders/consumers', { name: 'billing' });
    const deregistered = await send(
      'DELETE',
      `/streams/orders/consumers/${encodeURIComponent(CONSUMER_ID)}`,
    );

    // Assert
    expect(registered).toEqual({ status: 201, body: { consumer: { name: 'billing' } } });
    expect(deregistered.status).toBe(204);
    expect(kinesisMock.commandCalls(RegisterStreamConsumerCommand)[0]?.args[0].input).toEqual({
      StreamARN: STREAM_ARN,
      ConsumerName: 'billing',
    });
    expect(kinesisMock.commandCalls(DeregisterStreamConsumerCommand)[0]?.args[0].input).toEqual({
      ConsumerARN: CONSUMER_ARN,
    });
  });
});

describe('sharing policies', () => {
  it('should answer null when the stream has none', async () => {
    // Arrange
    kinesisMock.on(GetResourcePolicyCommand).resolves({ Policy: '{}' });

    // Act
    const { body } = await send('GET', '/streams/orders/policy');

    // Assert
    expect(body).toEqual({ policy: null });
  });

  it('should save the policy of a consumer', async () => {
    // Arrange
    kinesisMock.on(GetResourcePolicyCommand).resolves({ Policy: '{}' });
    kinesisMock.on(PutResourcePolicyCommand).resolves({});

    // Act
    const { status } = await send(
      'PUT',
      `/streams/orders/consumers/${encodeURIComponent(CONSUMER_ID)}/policy`,
      { policy: POLICY, loaded: null },
    );

    // Assert
    expect(status).toBe(204);
    expect(kinesisMock.commandCalls(PutResourcePolicyCommand)[0]?.args[0].input).toEqual({
      ResourceARN: CONSUMER_ARN,
      Policy: POLICY,
    });
  });

  it('should not replace a policy that was added elsewhere', async () => {
    // Arrange
    kinesisMock.on(GetResourcePolicyCommand).resolves({ Policy: POLICY });

    // Act
    const { status, body } = await send('PUT', '/streams/orders/policy', {
      policy: '{"Version":"2012-10-17"}',
      loaded: null,
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(kinesisMock.commandCalls(PutResourcePolicyCommand)).toHaveLength(0);
  });

  it('should delete the policy of the stream', async () => {
    // Arrange
    kinesisMock.on(DeleteResourcePolicyCommand).resolves({});

    // Act
    const { status } = await send('DELETE', '/streams/orders/policy');

    // Assert
    expect(status).toBe(204);
    expect(kinesisMock.commandCalls(DeleteResourcePolicyCommand)[0]?.args[0].input).toEqual({
      ResourceARN: STREAM_ARN,
    });
  });
});

describe('data viewer', () => {
  it('should list open and closed shards of every page', async () => {
    // Arrange
    const hashKeys = { StartingHashKey: '0', EndingHashKey: '1' };
    kinesisMock
      .on(ListShardsCommand, { StreamName: 'orders' })
      .resolves({
        Shards: [
          {
            ShardId: 'shardId-000000000000',
            HashKeyRange: hashKeys,
            SequenceNumberRange: { StartingSequenceNumber: '1', EndingSequenceNumber: '9' },
          },
        ],
        NextToken: 'more',
      })
      .on(ListShardsCommand, { NextToken: 'more' })
      .resolves({
        Shards: [
          {
            ShardId: 'shardId-000000000001',
            HashKeyRange: hashKeys,
            SequenceNumberRange: { StartingSequenceNumber: '10' },
          },
        ],
      });

    // Act
    const { body } = await send('GET', '/streams/orders/shards');

    // Assert
    expect(body.shards).toEqual([
      { id: 'shardId-000000000000', isClosed: true },
      { id: 'shardId-000000000001', isClosed: false },
    ]);
  });

  it('should read from a starting position and answer the bytes as base64', async () => {
    // Arrange
    kinesisMock.on(GetShardIteratorCommand).resolves({ ShardIterator: 'first' });
    kinesisMock.on(GetRecordsCommand, { ShardIterator: 'first' }).resolves({
      Records: [
        {
          PartitionKey: 'a',
          SequenceNumber: '49',
          ApproximateArrivalTimestamp: new Date('2026-12-01T10:00:00Z'),
          Data: new Uint8Array([0, 255, 128]),
        },
      ],
      NextShardIterator: 'second',
    });

    // Act
    const { body } = await send('POST', '/streams/orders/records/read', {
      shardId: 'shardId-000000000000',
      startingPosition: 'AT_TIMESTAMP',
      timestamp: '2026-12-01T09:00:00.000Z',
    });

    // Assert
    expect(kinesisMock.commandCalls(GetShardIteratorCommand)[0]?.args[0].input).toEqual({
      StreamName: 'orders',
      ShardId: 'shardId-000000000000',
      ShardIteratorType: 'AT_TIMESTAMP',
      Timestamp: new Date('2026-12-01T09:00:00Z'),
    });
    expect(body).toEqual({
      records: [
        {
          partitionKey: 'a',
          sequenceNumber: '49',
          arrivedAt: '2026-12-01T10:00:00.000Z',
          data: 'AP+A',
        },
      ],
      nextIterator: 'second',
    });
  });

  it('should go on with an iterator without asking for a new one', async () => {
    // Arrange
    kinesisMock.on(GetRecordsCommand, { ShardIterator: 'second' }).resolves({ Records: [] });

    // Act
    const { body } = await send('POST', '/streams/orders/records/read', { iterator: 'second' });

    // Assert
    expect(body).toEqual({ records: [], nextIterator: null });
    expect(kinesisMock.commandCalls(GetShardIteratorCommand)).toHaveLength(0);
  });

  it('should answer the name of the error for an iterator that is too old', async () => {
    // Arrange
    kinesisMock.on(GetRecordsCommand).rejects(kinesisError('ExpiredIteratorException', 'expired'));

    // Act
    const { status, body } = await send('POST', '/streams/orders/records/read', {
      iterator: 'old',
    });

    // Assert
    expect(status).toBe(400);
    expect(body.error).toEqual({ code: 'ExpiredIteratorException', message: 'expired' });
  });

  it('should refuse a sequence position without a sequence number', async () => {
    // Act
    const { status } = await send('POST', '/streams/orders/records/read', {
      shardId: 'shardId-000000000000',
      startingPosition: 'AT_SEQUENCE_NUMBER',
    });

    // Assert
    expect(status).toBe(400);
  });
});

describe('GET /streams/:name/metrics', () => {
  it('should read the metrics of the stream', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [
        {
          Id: 'incomingRecords',
          Timestamps: [new Date('2026-12-01T10:00:00Z')],
          Values: [7],
        },
      ],
    });

    // Act
    const { body } = await send(
      'GET',
      '/streams/orders/metrics?startTime=1796119200000&endTime=1796122800000&period=60',
    );

    // Assert
    expect(body.metrics).toContainEqual({
      id: 'incomingRecords',
      label: 'IncomingRecords',
      points: [{ timestamp: '2026-12-01T10:00:00.000Z', value: 7 }],
    });
    const query = cloudwatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
    expect(query?.MetricDataQueries?.[0]?.MetricStat?.Metric?.Dimensions).toEqual([
      { Name: 'StreamName', Value: 'orders' },
    ]);
  });
});
