import type { DataStreamDetails, DataStreamListItem, StreamConsumer } from './kinesis-types';

const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/clicks';

export const STREAM: DataStreamDetails = {
  name: 'clicks',
  arn: STREAM_ARN,
  status: 'ACTIVE',
  capacityMode: 'PROVISIONED',
  createdAt: '2026-12-01T08:30:00.000Z',
  openShardCount: 2,
  maxRecordSizeKib: 1024,
  recordDistribution: null,
  retentionHours: 24,
  encryptionKeyId: null,
  shardLevelMetrics: [],
  consumerCount: 0,
  tags: {},
};

export const LIST_ITEM: DataStreamListItem = { ...STREAM, hasSharingPolicy: false };

export const CONSUMER: StreamConsumer = {
  name: 'reports',
  arn: `${STREAM_ARN}/consumer/reports:1764577800`,
  status: 'ACTIVE',
  createdAt: '2026-12-01T09:00:00.000Z',
  hasSharingPolicy: false,
};

export const LIMITS = { shardLimit: 1000, openShardCount: 10 };

export const STREAM_URL = '/api/kinesis/streams/clicks';
export const STREAM_PATH = '/kinesis/data-streams/details/clicks';
