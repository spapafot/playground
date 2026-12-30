import {
  CreateStreamCommand,
  DeleteStreamCommand,
  DescribeLimitsCommand,
  DescribeStreamSummaryCommand,
  GetResourcePolicyCommand,
  KinesisClient,
  ListStreamsCommand,
  ListTagsForResourceCommand,
} from '@aws-sdk/client-kinesis';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, kinesisError, STREAM_ARN } from './test-routes.js';

const kinesisMock = mockClient(KinesisClient);
const send = createTestRoutes();

const SUMMARY = {
  StreamName: 'orders',
  StreamARN: STREAM_ARN,
  StreamStatus: 'ACTIVE' as const,
  RetentionPeriodHours: 48,
  StreamCreationTimestamp: new Date('2026-12-01T10:00:00Z'),
  EnhancedMonitoring: [{ ShardLevelMetrics: ['IncomingBytes' as const] }],
  OpenShardCount: 2,
  StreamModeDetails: { StreamMode: 'PROVISIONED' as const },
  EncryptionType: 'KMS' as const,
  KeyId: 'alias/aws/kinesis',
  ConsumerCount: 1,
  MaxRecordSizeInKiB: 1024,
};
const STREAM = {
  name: 'orders',
  arn: STREAM_ARN,
  status: 'ACTIVE',
  capacityMode: 'PROVISIONED',
  createdAt: '2026-12-01T10:00:00.000Z',
  openShardCount: 2,
  maxRecordSizeKib: 1024,
  recordDistribution: null,
  retentionHours: 48,
  encryptionKeyId: 'alias/aws/kinesis',
  shardLevelMetrics: ['IncomingBytes'],
  consumerCount: 1,
};

beforeEach(() => {
  kinesisMock.reset();
});

describe('GET /streams', () => {
  it('should read the details of the streams of every page', async () => {
    // Arrange
    kinesisMock
      .on(ListStreamsCommand, { NextToken: undefined })
      .resolves({ StreamNames: ['orders'], HasMoreStreams: true, NextToken: 'more' })
      .on(ListStreamsCommand, { NextToken: 'more' })
      .resolves({ StreamNames: ['clicks'], HasMoreStreams: false })
      .on(DescribeStreamSummaryCommand, { StreamName: 'orders' })
      .resolves({ StreamDescriptionSummary: SUMMARY })
      .on(DescribeStreamSummaryCommand, { StreamName: 'clicks' })
      .resolves({
        StreamDescriptionSummary: {
          ...SUMMARY,
          StreamName: 'clicks',
          StreamARN: 'arn:clicks',
          StreamModeDetails: { StreamMode: 'ON_DEMAND' },
          RecordDistributionStrategy: 'AUTO',
          EncryptionType: 'NONE',
          KeyId: undefined,
        },
      })
      .on(GetResourcePolicyCommand, { ResourceARN: STREAM_ARN })
      .resolves({ Policy: '{"Version":"2012-10-17","Statement":[]}' })
      .on(GetResourcePolicyCommand, { ResourceARN: 'arn:clicks' })
      .resolves({ Policy: '{}' });

    // Act
    const { body } = await send('GET', '/streams');

    // Assert
    expect(body.streams).toEqual([
      { ...STREAM, hasSharingPolicy: true },
      {
        ...STREAM,
        name: 'clicks',
        arn: 'arn:clicks',
        capacityMode: 'ON_DEMAND',
        recordDistribution: 'AUTO',
        encryptionKeyId: null,
        hasSharingPolicy: false,
      },
    ]);
  });

  it('should leave out a stream that was deleted meanwhile', async () => {
    // Arrange
    kinesisMock
      .on(ListStreamsCommand)
      .resolves({ StreamNames: ['orders'], HasMoreStreams: false })
      .on(DescribeStreamSummaryCommand)
      .rejects(kinesisError('ResourceNotFoundException'));

    // Act
    const { status, body } = await send('GET', '/streams');

    // Assert
    expect(status).toBe(200);
    expect(body.streams).toEqual([]);
  });
});

describe('GET /streams/:name', () => {
  it('should answer the stream with its tags', async () => {
    // Arrange
    kinesisMock
      .on(DescribeStreamSummaryCommand)
      .resolves({ StreamDescriptionSummary: SUMMARY })
      .on(ListTagsForResourceCommand, { ResourceARN: STREAM_ARN })
      .resolves({ Tags: [{ Key: 'team', Value: 'shop' }, { Key: 'empty' }] });

    // Act
    const { body } = await send('GET', '/streams/orders');

    // Assert
    expect(body.stream).toEqual({ ...STREAM, tags: { team: 'shop', empty: '' } });
  });

  it('should answer 404 when the stream does not exist', async () => {
    // Arrange
    kinesisMock
      .on(DescribeStreamSummaryCommand)
      .rejects(kinesisError('ResourceNotFoundException', 'Stream orders not found'));

    // Act
    const { status, body } = await send('GET', '/streams/orders');

    // Assert
    expect(status).toBe(404);
    expect(body.error.message).toBe('Stream orders not found');
  });
});

describe('POST /streams', () => {
  it('should create a provisioned stream with its settings', async () => {
    // Arrange
    kinesisMock.on(CreateStreamCommand).resolves({});

    // Act
    const { status, body } = await send('POST', '/streams', {
      name: 'orders',
      capacityMode: 'PROVISIONED',
      shardCount: 3,
      maxRecordSizeKib: 2048,
      tags: { team: 'shop' },
    });

    // Assert
    expect(status).toBe(201);
    expect(body).toEqual({ stream: { name: 'orders' } });
    expect(kinesisMock.commandCalls(CreateStreamCommand)[0]?.args[0].input).toEqual({
      StreamName: 'orders',
      StreamModeDetails: { StreamMode: 'PROVISIONED' },
      ShardCount: 3,
      MaxRecordSizeInKiB: 2048,
      Tags: { team: 'shop' },
    });
  });

  it('should create an on-demand stream with a distribution strategy and without shards', async () => {
    // Arrange
    kinesisMock.on(CreateStreamCommand).resolves({});

    // Act
    await send('POST', '/streams', {
      name: 'orders',
      capacityMode: 'ON_DEMAND',
      recordDistribution: 'AUTO',
      tags: {},
    });

    // Assert
    expect(kinesisMock.commandCalls(CreateStreamCommand)[0]?.args[0].input).toEqual({
      StreamName: 'orders',
      StreamModeDetails: { StreamMode: 'ON_DEMAND' },
      RecordDistributionStrategy: 'AUTO',
    });
  });

  it.each([
    ['a name with a space', { name: 'my orders', capacityMode: 'ON_DEMAND' }],
    ['a provisioned stream without shards', { name: 'orders', capacityMode: 'PROVISIONED' }],
    ['a record size below 1024', { name: 'a', capacityMode: 'ON_DEMAND', maxRecordSizeKib: 100 }],
    ['a reserved tag', { name: 'a', capacityMode: 'ON_DEMAND', tags: { 'aws:x': '1' } }],
  ])('should refuse %s', async (_case, input) => {
    // Act
    const { status } = await send('POST', '/streams', input);

    // Assert
    expect(status).toBe(400);
    expect(kinesisMock.commandCalls(CreateStreamCommand)).toHaveLength(0);
  });

  it('should answer 409 for a name that is taken', async () => {
    // Arrange
    kinesisMock.on(CreateStreamCommand).rejects(kinesisError('ResourceInUseException', 'taken'));

    // Act
    const { status, body } = await send('POST', '/streams', {
      name: 'orders',
      capacityMode: 'ON_DEMAND',
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toBe('taken');
  });
});

describe('DELETE /streams/:name', () => {
  it('should delete the stream together with its consumers', async () => {
    // Arrange
    kinesisMock.on(DeleteStreamCommand).resolves({});

    // Act
    const { status } = await send('DELETE', '/streams/orders');

    // Assert
    expect(status).toBe(204);
    expect(kinesisMock.commandCalls(DeleteStreamCommand)[0]?.args[0].input).toEqual({
      StreamName: 'orders',
      EnforceConsumerDeletion: true,
    });
  });
});

describe('GET /limits', () => {
  it('should answer the quota and the shards in use', async () => {
    // Arrange
    kinesisMock.on(DescribeLimitsCommand).resolves({ ShardLimit: 1000, OpenShardCount: 8 });

    // Act
    const { body } = await send('GET', '/limits');

    // Assert
    expect(body).toEqual({ limits: { shardLimit: 1000, openShardCount: 8 } });
  });
});
