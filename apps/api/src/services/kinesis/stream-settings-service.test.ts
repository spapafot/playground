import {
  DecreaseStreamRetentionPeriodCommand,
  DescribeStreamSummaryCommand,
  DisableEnhancedMonitoringCommand,
  EnableEnhancedMonitoringCommand,
  IncreaseStreamRetentionPeriodCommand,
  KinesisClient,
  ListTagsForResourceCommand,
  StartStreamEncryptionCommand,
  StopStreamEncryptionCommand,
  type StreamDescriptionSummary,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateMaxRecordSizeCommand,
  UpdateShardCountCommand,
  UpdateStreamModeCommand,
  UpdateStreamRecordDistributionStrategyCommand,
} from '@aws-sdk/client-kinesis';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRoutes, kinesisError, STREAM_ARN } from './test-routes.js';

const kinesisMock = mockClient(KinesisClient);
const send = createTestRoutes();

function givenStream(summary: Partial<StreamDescriptionSummary> = {}): void {
  kinesisMock.on(DescribeStreamSummaryCommand).resolves({
    StreamDescriptionSummary: {
      StreamName: 'orders',
      StreamARN: STREAM_ARN,
      StreamStatus: 'ACTIVE',
      RetentionPeriodHours: 24,
      StreamCreationTimestamp: new Date('2026-12-01T10:00:00Z'),
      EnhancedMonitoring: [{ ShardLevelMetrics: [] }],
      OpenShardCount: 2,
      StreamModeDetails: { StreamMode: 'PROVISIONED' },
      EncryptionType: 'NONE',
      MaxRecordSizeInKiB: 1024,
      ...summary,
    },
  });
}

/** The changing calls, without the reads before them. */
function sentChanges(): unknown[] {
  return kinesisMock
    .calls()
    .filter(
      ({ args: [command] }) =>
        !(command instanceof DescribeStreamSummaryCommand) &&
        !(command instanceof ListTagsForResourceCommand),
    )
    .map(({ args: [command] }) => ({ [command.constructor.name]: command.input }));
}

beforeEach(() => {
  kinesisMock.reset();
  kinesisMock.onAnyCommand().resolves({});
  givenStream();
});

describe('one setting at a time', () => {
  it.each([
    [
      'capacity-mode',
      { value: 'ON_DEMAND', loaded: 'PROVISIONED' },
      {
        [UpdateStreamModeCommand.name]: {
          StreamARN: STREAM_ARN,
          StreamModeDetails: { StreamMode: 'ON_DEMAND' },
        },
      },
    ],
    [
      'shard-count',
      { value: 4, loaded: 2 },
      {
        [UpdateShardCountCommand.name]: {
          StreamARN: STREAM_ARN,
          TargetShardCount: 4,
          ScalingType: 'UNIFORM_SCALING',
        },
      },
    ],
    [
      'max-record-size',
      { value: 2048, loaded: 1024 },
      {
        [UpdateMaxRecordSizeCommand.name]: { StreamARN: STREAM_ARN, MaxRecordSizeInKiB: 2048 },
      },
    ],
    [
      'record-distribution',
      { value: 'AUTO' },
      {
        [UpdateStreamRecordDistributionStrategyCommand.name]: {
          StreamARN: STREAM_ARN,
          RecordDistributionStrategy: 'AUTO',
        },
      },
    ],
    [
      'retention-period',
      { value: 168, loaded: 24 },
      {
        [IncreaseStreamRetentionPeriodCommand.name]: {
          StreamARN: STREAM_ARN,
          RetentionPeriodHours: 168,
        },
      },
    ],
    [
      'encryption',
      { value: 'alias/aws/kinesis', loaded: null },
      {
        [StartStreamEncryptionCommand.name]: {
          StreamARN: STREAM_ARN,
          EncryptionType: 'KMS',
          KeyId: 'alias/aws/kinesis',
        },
      },
    ],
  ])('should save %s', async (path, body, expected) => {
    // Act
    const { status } = await send('PUT', `/streams/orders/${path}`, body);

    // Assert
    expect(status).toBe(204);
    expect(sentChanges()).toEqual([expected]);
  });

  it('should not call Kinesis for a value that the stream has already', async () => {
    // Act
    const { status } = await send('PUT', '/streams/orders/shard-count', { value: 2, loaded: 2 });

    // Assert
    expect(status).toBe(204);
    expect(sentChanges()).toEqual([]);
  });

  it('should save nothing when the value was changed elsewhere', async () => {
    // Arrange
    givenStream({ OpenShardCount: 6 });

    // Act
    const { status, body } = await send('PUT', '/streams/orders/shard-count', {
      value: 4,
      loaded: 2,
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
    expect(body.error.message).toContain('The number of shards of orders changed');
    expect(sentChanges()).toEqual([]);
  });

  it('should answer 409 with the message of Kinesis while the stream is updating', async () => {
    // Arrange
    kinesisMock
      .on(UpdateStreamModeCommand)
      .rejects(kinesisError('ResourceInUseException', 'instead in state UPDATING'));

    // Act
    const { status, body } = await send('PUT', '/streams/orders/capacity-mode', {
      value: 'ON_DEMAND',
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toBe('instead in state UPDATING');
  });
});

describe('retention and encryption', () => {
  it('should decrease the retention period', async () => {
    // Arrange
    givenStream({ RetentionPeriodHours: 168 });

    // Act
    await send('PUT', '/streams/orders/retention-period', { value: 48, loaded: 168 });

    // Assert
    expect(sentChanges()).toEqual([
      {
        [DecreaseStreamRetentionPeriodCommand.name]: {
          StreamARN: STREAM_ARN,
          RetentionPeriodHours: 48,
        },
      },
    ]);
  });

  it('should turn the encryption off with the key that is in use', async () => {
    // Arrange
    givenStream({ EncryptionType: 'KMS', KeyId: 'key-1' });

    // Act
    await send('PUT', '/streams/orders/encryption', { value: null, loaded: 'key-1' });

    // Assert
    expect(sentChanges()).toEqual([
      {
        [StopStreamEncryptionCommand.name]: {
          StreamARN: STREAM_ARN,
          EncryptionType: 'KMS',
          KeyId: 'key-1',
        },
      },
    ]);
  });
});

describe('shard-level metrics', () => {
  it('should turn metrics on and off and keep one that was added elsewhere', async () => {
    // Arrange
    givenStream({
      EnhancedMonitoring: [{ ShardLevelMetrics: ['IncomingBytes', 'OutgoingRecords'] }],
    });

    // Act
    await send('PUT', '/streams/orders/shard-level-metrics', {
      value: ['OutgoingBytes'],
      loaded: ['IncomingBytes'],
    });

    // Assert
    expect(sentChanges()).toEqual([
      {
        [EnableEnhancedMonitoringCommand.name]: {
          StreamARN: STREAM_ARN,
          ShardLevelMetrics: ['OutgoingBytes'],
        },
      },
      {
        [DisableEnhancedMonitoringCommand.name]: {
          StreamARN: STREAM_ARN,
          ShardLevelMetrics: ['IncomingBytes'],
        },
      },
    ]);
  });

  it('should undo the first call when the second one is refused', async () => {
    // Arrange
    givenStream({ EnhancedMonitoring: [{ ShardLevelMetrics: ['IncomingBytes'] }] });
    kinesisMock
      .on(DisableEnhancedMonitoringCommand, { ShardLevelMetrics: ['IncomingBytes'] })
      .rejects(kinesisError('ResourceInUseException'));

    // Act
    const { status } = await send('PUT', '/streams/orders/shard-level-metrics', {
      value: ['OutgoingBytes'],
    });

    // Assert
    expect(status).toBe(409);
    expect(sentChanges().at(-1)).toEqual({
      [DisableEnhancedMonitoringCommand.name]: {
        StreamARN: STREAM_ARN,
        ShardLevelMetrics: ['OutgoingBytes'],
      },
    });
  });
});

describe('tags', () => {
  it('should save only what the user changed', async () => {
    // Arrange
    kinesisMock.on(ListTagsForResourceCommand).resolves({
      Tags: [
        { Key: 'team', Value: 'shop' },
        { Key: 'old', Value: '1' },
        { Key: 'elsewhere', Value: '2' },
      ],
    });

    // Act
    const { status } = await send('PUT', '/streams/orders/tags', {
      tags: { team: 'store' },
      loaded: { team: 'shop', old: '1' },
    });

    // Assert
    expect(status).toBe(204);
    expect(sentChanges()).toEqual([
      { [UntagResourceCommand.name]: { ResourceARN: STREAM_ARN, TagKeys: ['old'] } },
      { [TagResourceCommand.name]: { ResourceARN: STREAM_ARN, Tags: { team: 'store' } } },
    ]);
  });
});
