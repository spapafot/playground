import {
  CreateStreamCommand,
  DeleteStreamCommand,
  DescribeLimitsCommand,
  DescribeStreamSummaryCommand,
  ListTagsForResourceCommand,
  type MetricsName,
  paginateListStreams,
  type RecordDistributionStrategy,
  type StreamDescriptionSummary,
  type StreamMode,
} from '@aws-sdk/client-kinesis';
import { readEach } from '../shared/read-each.js';
import type { TagMap } from '../shared/save-tags.js';
import { isGone, type KinesisContext } from './kinesis-common.js';
import { readPolicyText } from './sharing-policy-service.js';

export interface DataStreamDto {
  name: string;
  arn: string;
  /** "CREATING", "DELETING", "ACTIVE" or "UPDATING". */
  status: string;
  capacityMode: StreamMode;
  createdAt: string | null;
  /** The shards that take records, without the closed ones. */
  openShardCount: number;
  maxRecordSizeKib: number | null;
  /** Only an on-demand stream has one. */
  recordDistribution: RecordDistributionStrategy | null;
  retentionHours: number;
  /** The key as it was given: an ID, an ARN or an alias. Null without encryption. */
  encryptionKeyId: string | null;
  shardLevelMetrics: MetricsName[];
  consumerCount: number;
}

export interface DataStreamListItemDto extends DataStreamDto {
  hasSharingPolicy: boolean;
}

export interface DataStreamDetailsDto extends DataStreamDto {
  tags: TagMap;
}

export interface StreamLimitsDto {
  shardLimit: number;
  /** Over all streams of the account. */
  openShardCount: number;
}

export interface CreateDataStreamInput {
  name: string;
  capacityMode: StreamMode;
  shardCount?: number;
  recordDistribution?: RecordDistributionStrategy;
  maxRecordSizeKib?: number;
  tags?: TagMap;
}

export function toDataStream(summary: StreamDescriptionSummary): DataStreamDto {
  return {
    name: summary.StreamName ?? '',
    arn: summary.StreamARN ?? '',
    status: summary.StreamStatus ?? '',
    // A stream from before the two modes has no mode and works as a provisioned one
    capacityMode: summary.StreamModeDetails?.StreamMode ?? 'PROVISIONED',
    createdAt: summary.StreamCreationTimestamp?.toISOString() ?? null,
    openShardCount: summary.OpenShardCount ?? 0,
    maxRecordSizeKib: summary.MaxRecordSizeInKiB ?? null,
    recordDistribution: summary.RecordDistributionStrategy ?? null,
    retentionHours: summary.RetentionPeriodHours ?? 0,
    encryptionKeyId: summary.EncryptionType === 'KMS' ? (summary.KeyId ?? '') : null,
    shardLevelMetrics: (summary.EnhancedMonitoring ?? []).flatMap(
      ({ ShardLevelMetrics: metrics = [] }) => metrics,
    ),
    consumerCount: summary.ConsumerCount ?? 0,
  };
}

export async function readStream(context: KinesisContext, name: string): Promise<DataStreamDto> {
  const { StreamDescriptionSummary: summary } = await context
    .kinesis()
    .send(new DescribeStreamSummaryCommand({ StreamName: name }));
  return toDataStream(summary ?? ({} as StreamDescriptionSummary));
}

export async function readStreamTags(context: KinesisContext, arn: string): Promise<TagMap> {
  const { Tags: tags = [] } = await context
    .kinesis()
    .send(new ListTagsForResourceCommand({ ResourceARN: arn }));
  return Object.fromEntries(tags.map(({ Key: key = '', Value: value = '' }) => [key, value]));
}

async function listStreamNames(context: KinesisContext): Promise<string[]> {
  const names: string[] = [];
  for await (const page of paginateListStreams({ client: context.kinesis() }, {})) {
    names.push(...(page.StreamNames ?? []));
  }
  return names;
}

export async function listDataStreams(context: KinesisContext): Promise<DataStreamListItemDto[]> {
  const names = await listStreamNames(context);
  const streams = await readEach(names, async (name): Promise<DataStreamListItemDto[]> => {
    try {
      const stream = await readStream(context, name);
      const policy = await readPolicyText(context, stream.arn);
      return [{ ...stream, hasSharingPolicy: policy !== null }];
    } catch (error) {
      // Deleted since the names were read
      if (isGone(error)) return [];
      throw error;
    }
  });
  return streams.flat();
}

export async function countDataStreams(context: KinesisContext): Promise<number> {
  return (await listStreamNames(context)).length;
}

export async function getDataStream(
  context: KinesisContext,
  name: string,
): Promise<DataStreamDetailsDto> {
  const stream = await readStream(context, name);
  return { ...stream, tags: await readStreamTags(context, stream.arn) };
}

export async function createDataStream(
  context: KinesisContext,
  input: CreateDataStreamInput,
): Promise<{ name: string }> {
  await context.kinesis().send(
    new CreateStreamCommand({
      StreamName: input.name,
      StreamModeDetails: { StreamMode: input.capacityMode },
      ShardCount: input.shardCount,
      RecordDistributionStrategy: input.recordDistribution,
      MaxRecordSizeInKiB: input.maxRecordSizeKib,
      ...(input.tags && Object.keys(input.tags).length > 0 && { Tags: input.tags }),
    }),
  );
  return { name: input.name };
}

/** The consumers with enhanced fan-out go too: without that, Kinesis refuses a stream with one. */
export async function deleteDataStream(context: KinesisContext, name: string): Promise<void> {
  await context
    .kinesis()
    .send(new DeleteStreamCommand({ StreamName: name, EnforceConsumerDeletion: true }));
}

export async function getStreamLimits(context: KinesisContext): Promise<StreamLimitsDto> {
  const limits = await context.kinesis().send(new DescribeLimitsCommand({}));
  return { shardLimit: limits.ShardLimit ?? 0, openShardCount: limits.OpenShardCount ?? 0 };
}
