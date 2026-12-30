import {
  DeleteDeliveryStreamCommand,
  type DeliveryStreamDescription,
  type DeliveryStreamEncryptionConfiguration,
  DescribeDeliveryStreamCommand,
  ListDeliveryStreamsCommand,
  ListTagsForDeliveryStreamCommand,
} from '@aws-sdk/client-firehose';
import { readEach } from '../shared/read-each.js';
import type { TagMap } from '../shared/save-tags.js';
import { type DestinationSettings, readDestination } from './destination.js';
import { type FirehoseContext, isGone } from './firehose-common.js';
import { withdrawStreamPermissions } from './stream-permissions.js';

export interface KinesisSourceDto {
  streamArn: string;
  roleArn: string;
}

export interface EncryptionDto {
  /** "ENABLED", "ENABLING", "ENABLING_FAILED", "DISABLED", "DISABLING" or "DISABLING_FAILED". */
  status: string;
  /** Null for the key that Firehose owns. */
  keyArn: string | null;
  failure: string | null;
}

export interface FirehoseStreamDto extends DestinationSettings {
  name: string;
  arn: string;
  /** "CREATING", "ACTIVE", "DELETING", "CREATING_FAILED" or "DELETING_FAILED". */
  status: string;
  /** Why the stream could not be created or deleted. */
  failure: string | null;
  createdAt: string | null;
  /** Null for Direct PUT. */
  kinesisSource: KinesisSourceDto | null;
  encryption: EncryptionDto;
}

export interface FirehoseStreamDetailsDto extends FirehoseStreamDto {
  tags: TagMap;
}

const LIST_LIMIT = 100;
const TAGS_LIMIT = 50;

function readEncryption(
  encryption: DeliveryStreamEncryptionConfiguration | undefined,
): EncryptionDto {
  return {
    status: encryption?.Status ?? 'DISABLED',
    keyArn: encryption?.KeyARN ?? null,
    failure: encryption?.FailureDescription?.Details ?? null,
  };
}

export function toFirehoseStream(stream: DeliveryStreamDescription): FirehoseStreamDto {
  const source = stream.Source?.KinesisStreamSourceDescription;
  return {
    name: stream.DeliveryStreamName ?? '',
    arn: stream.DeliveryStreamARN ?? '',
    status: stream.DeliveryStreamStatus ?? '',
    failure: stream.FailureDescription?.Details ?? null,
    createdAt: stream.CreateTimestamp?.toISOString() ?? null,
    kinesisSource: source
      ? { streamArn: source.KinesisStreamARN ?? '', roleArn: source.RoleARN ?? '' }
      : null,
    encryption: readEncryption(stream.DeliveryStreamEncryptionConfiguration),
    ...readDestination(stream),
  };
}

export async function describeStream(
  context: FirehoseContext,
  name: string,
): Promise<DeliveryStreamDescription> {
  const { DeliveryStreamDescription: stream } = await context
    .firehose()
    .send(new DescribeDeliveryStreamCommand({ DeliveryStreamName: name }));
  return stream ?? ({} as DeliveryStreamDescription);
}

/** Firehose lists names only, and goes on after the last name of the page before. */
async function listStreamNames(context: FirehoseContext): Promise<string[]> {
  const names: string[] = [];
  let hasMore = true;
  while (hasMore) {
    const page = await context.firehose().send(
      new ListDeliveryStreamsCommand({
        Limit: LIST_LIMIT,
        ExclusiveStartDeliveryStreamName: names.at(-1),
      }),
    );
    const pageNames = page.DeliveryStreamNames ?? [];
    names.push(...pageNames);
    hasMore = page.HasMoreDeliveryStreams === true && pageNames.length > 0;
  }
  return names;
}

export async function listFirehoseStreams(context: FirehoseContext): Promise<FirehoseStreamDto[]> {
  const names = await listStreamNames(context);
  const streams = await readEach(names, async (name): Promise<FirehoseStreamDto[]> => {
    try {
      return [toFirehoseStream(await describeStream(context, name))];
    } catch (error) {
      // Deleted since the names were read
      if (isGone(error)) return [];
      throw error;
    }
  });
  return streams.flat();
}

export async function countFirehoseStreams(context: FirehoseContext): Promise<number> {
  return (await listStreamNames(context)).length;
}

export async function readStreamTags(context: FirehoseContext, name: string): Promise<TagMap> {
  const tags: TagMap = {};
  let lastKey: string | undefined;
  let hasMore = true;
  while (hasMore) {
    const page = await context.firehose().send(
      new ListTagsForDeliveryStreamCommand({
        DeliveryStreamName: name,
        Limit: TAGS_LIMIT,
        ExclusiveStartTagKey: lastKey,
      }),
    );
    const pageTags = page.Tags ?? [];
    for (const { Key: key = '', Value: value = '' } of pageTags) tags[key] = value;
    lastKey = pageTags.at(-1)?.Key;
    hasMore = page.HasMoreTags === true && lastKey !== undefined;
  }
  return tags;
}

export async function getFirehoseStream(
  context: FirehoseContext,
  name: string,
): Promise<FirehoseStreamDetailsDto> {
  const [stream, tags] = await Promise.all([
    describeStream(context, name),
    readStreamTags(context, name),
  ]);
  return { ...toFirehoseStream(stream), tags };
}

export async function deleteFirehoseStream(context: FirehoseContext, name: string): Promise<void> {
  const stream = toFirehoseStream(await describeStream(context, name));
  await context.firehose().send(new DeleteDeliveryStreamCommand({ DeliveryStreamName: name }));
  await withdrawStreamPermissions(context, stream);
}
