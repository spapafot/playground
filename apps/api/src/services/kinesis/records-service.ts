import {
  GetRecordsCommand,
  GetShardIteratorCommand,
  ListShardsCommand,
  type Shard,
  type ShardIteratorType,
} from '@aws-sdk/client-kinesis';
import type { KinesisContext } from './kinesis-common.js';

/** Enough for one look, and far below what one call returns at most. */
const RECORDS_PER_READ = 100;

export interface ShardDto {
  id: string;
  /** A closed shard takes no new records, and its own ones stay until they expire. */
  isClosed: boolean;
}

export interface StreamRecordDto {
  partitionKey: string;
  sequenceNumber: string;
  arrivedAt: string | null;
  /** The bytes as base64: a record can hold anything. */
  data: string;
}

export interface RecordsPageDto {
  records: StreamRecordDto[];
  /** Where the next read goes on. Null at the end of a closed shard. */
  nextIterator: string | null;
}

/** Where a read begins: a place in a shard, or the iterator that an earlier read returned. */
export type ReadPosition =
  | {
      shardId: string;
      startingPosition: ShardIteratorType;
      sequenceNumber?: string;
      timestamp?: string;
    }
  | { iterator: string };

export async function listShards(context: KinesisContext, streamName: string): Promise<ShardDto[]> {
  const shards: Shard[] = [];
  let nextToken: string | undefined;
  do {
    // Kinesis refuses the stream name together with a token
    const page = await context
      .kinesis()
      .send(
        new ListShardsCommand(nextToken ? { NextToken: nextToken } : { StreamName: streamName }),
      );
    shards.push(...(page.Shards ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return shards.map((shard) => ({
    id: shard.ShardId ?? '',
    isClosed: shard.SequenceNumberRange?.EndingSequenceNumber !== undefined,
  }));
}

async function resolveIterator(
  context: KinesisContext,
  streamName: string,
  position: ReadPosition,
): Promise<string | undefined> {
  if ('iterator' in position) return position.iterator;
  const { ShardIterator: iterator } = await context.kinesis().send(
    new GetShardIteratorCommand({
      StreamName: streamName,
      ShardId: position.shardId,
      ShardIteratorType: position.startingPosition,
      StartingSequenceNumber: position.sequenceNumber,
      ...(position.timestamp && { Timestamp: new Date(position.timestamp) }),
    }),
  );
  return iterator;
}

export async function readRecords(
  context: KinesisContext,
  streamName: string,
  position: ReadPosition,
): Promise<RecordsPageDto> {
  const page = await context.kinesis().send(
    new GetRecordsCommand({
      ShardIterator: await resolveIterator(context, streamName, position),
      Limit: RECORDS_PER_READ,
    }),
  );
  return {
    records: (page.Records ?? []).map((record) => ({
      partitionKey: record.PartitionKey ?? '',
      sequenceNumber: record.SequenceNumber ?? '',
      arrivedAt: record.ApproximateArrivalTimestamp?.toISOString() ?? null,
      data: Buffer.from(record.Data ?? []).toString('base64'),
    })),
    nextIterator: page.NextShardIterator ?? null,
  };
}
