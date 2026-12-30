export type CapacityMode = 'ON_DEMAND' | 'PROVISIONED';
export type RecordDistribution = 'USER_PARTITION_KEY' | 'AUTO';
export type TagMap = Record<string, string>;

export interface DataStream {
  name: string;
  arn: string;
  /** "CREATING", "DELETING", "ACTIVE" or "UPDATING". */
  status: string;
  capacityMode: CapacityMode;
  createdAt: string | null;
  /** The shards that take records, without the closed ones. */
  openShardCount: number;
  maxRecordSizeKib: number | null;
  /** Only an on-demand stream has one. */
  recordDistribution: RecordDistribution | null;
  retentionHours: number;
  /** The key as it was given: an ID, an ARN or an alias. Null without encryption. */
  encryptionKeyId: string | null;
  shardLevelMetrics: string[];
  consumerCount: number;
}

export interface DataStreamListItem extends DataStream {
  hasSharingPolicy: boolean;
}

export interface DataStreamDetails extends DataStream {
  tags: TagMap;
}

export interface CreateDataStreamInput {
  name: string;
  capacityMode: CapacityMode;
  shardCount?: number;
  recordDistribution?: RecordDistribution;
  maxRecordSizeKib: number;
  tags: TagMap;
}

export interface StreamLimits {
  shardLimit: number;
  /** Over all streams of the account. */
  openShardCount: number;
}

/** The settings that the API saves one at a time, by the end of their route. */
export interface StreamSettings {
  'capacity-mode': CapacityMode;
  'shard-count': number;
  'max-record-size': number | null;
  'record-distribution': RecordDistribution | null;
  'retention-period': number;
  encryption: string | null;
  'shard-level-metrics': string[];
}

export type StreamSettingName = keyof StreamSettings;

export interface StreamConsumer {
  name: string;
  arn: string;
  /** "CREATING", "DELETING" or "ACTIVE". */
  status: string | null;
  createdAt: string | null;
  hasSharingPolicy: boolean;
}

/** What a sharing policy belongs to. */
export interface PolicySubject {
  streamName: string;
  /** "<name>:<registration time>", the end of the ARN of a consumer. */
  consumerId?: string;
}

export interface Shard {
  id: string;
  /** A closed shard takes no new records, and its own ones stay until they expire. */
  isClosed: boolean;
}

export type StartingPosition =
  'LATEST' | 'TRIM_HORIZON' | 'AT_SEQUENCE_NUMBER' | 'AFTER_SEQUENCE_NUMBER' | 'AT_TIMESTAMP';

/** Where a read begins: a place in a shard, or the iterator that an earlier read returned. */
export type ReadPosition =
  | {
      shardId: string;
      startingPosition: StartingPosition;
      sequenceNumber?: string;
      timestamp?: string;
    }
  | { iterator: string };

export interface StreamRecord {
  partitionKey: string;
  sequenceNumber: string;
  arrivedAt: string | null;
  /** The bytes as base64. */
  data: string;
}

export interface RecordsPage {
  records: StreamRecord[];
  /** Where the next read goes on. Null at the end of a closed shard. */
  nextIterator: string | null;
}
