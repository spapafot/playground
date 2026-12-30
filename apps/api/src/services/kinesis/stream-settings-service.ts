import {
  DecreaseStreamRetentionPeriodCommand,
  DisableEnhancedMonitoringCommand,
  EnableEnhancedMonitoringCommand,
  IncreaseStreamRetentionPeriodCommand,
  type MetricsName,
  type RecordDistributionStrategy,
  StartStreamEncryptionCommand,
  StopStreamEncryptionCommand,
  type StreamMode,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateMaxRecordSizeCommand,
  UpdateShardCountCommand,
  UpdateStreamModeCommand,
  UpdateStreamRecordDistributionStrategyCommand,
} from '@aws-sdk/client-kinesis';
import { applyListEdit, assertLoadedState } from '../shared/loaded-state.js';
import { saveTags, type TagsChange } from '../shared/save-tags.js';
import { withRollback } from '../shared/with-rollback.js';
import type { KinesisContext } from './kinesis-common.js';
import { type DataStreamDto, readStream, readStreamTags } from './streams-service.js';

/** A setting of a stream as a form sends it, with the value that the form was opened with. */
export interface SettingChange<Value> {
  value: Value;
  loaded?: Value;
}

/**
 * Kinesis changes one setting per call, so each edit page saves on its own. The stream is read
 * again first: a value that was changed elsewhere since the page was opened is not overwritten.
 */
async function saveSetting<Value>(
  context: KinesisContext,
  name: string,
  { value, loaded }: SettingChange<Value>,
  setting: { label: string; read: (stream: DataStreamDto) => Value },
  write: (stream: DataStreamDto) => Promise<unknown>,
): Promise<void> {
  const stream = await readStream(context, name);
  const current = setting.read(stream);
  assertLoadedState(`The ${setting.label} of ${name}`, loaded, current);
  if (value !== current) await write(stream);
}

export function saveCapacityMode(
  context: KinesisContext,
  name: string,
  change: SettingChange<StreamMode>,
): Promise<void> {
  return saveSetting(
    context,
    name,
    change,
    { label: 'capacity mode', read: ({ capacityMode }) => capacityMode },
    ({ arn }) =>
      context.kinesis().send(
        new UpdateStreamModeCommand({
          StreamARN: arn,
          StreamModeDetails: { StreamMode: change.value },
        }),
      ),
  );
}

export function saveShardCount(
  context: KinesisContext,
  name: string,
  change: SettingChange<number>,
): Promise<void> {
  return saveSetting(
    context,
    name,
    change,
    { label: 'number of shards', read: ({ openShardCount }) => openShardCount },
    ({ arn }) =>
      context.kinesis().send(
        new UpdateShardCountCommand({
          StreamARN: arn,
          TargetShardCount: change.value,
          ScalingType: 'UNIFORM_SCALING',
        }),
      ),
  );
}

export function saveMaxRecordSize(
  context: KinesisContext,
  name: string,
  change: SettingChange<number | null>,
): Promise<void> {
  return saveSetting(
    context,
    name,
    change,
    { label: 'maximum record size', read: ({ maxRecordSizeKib }) => maxRecordSizeKib },
    ({ arn }) =>
      context.kinesis().send(
        new UpdateMaxRecordSizeCommand({
          StreamARN: arn,
          MaxRecordSizeInKiB: change.value ?? undefined,
        }),
      ),
  );
}

export function saveRecordDistribution(
  context: KinesisContext,
  name: string,
  change: SettingChange<RecordDistributionStrategy | null>,
): Promise<void> {
  return saveSetting(
    context,
    name,
    change,
    {
      label: 'record distribution strategy',
      read: ({ recordDistribution }) => recordDistribution,
    },
    ({ arn }) =>
      context.kinesis().send(
        new UpdateStreamRecordDistributionStrategyCommand({
          StreamARN: arn,
          RecordDistributionStrategy: change.value ?? undefined,
        }),
      ),
  );
}

export function saveRetentionPeriod(
  context: KinesisContext,
  name: string,
  change: SettingChange<number>,
): Promise<void> {
  return saveSetting(
    context,
    name,
    change,
    { label: 'data retention period', read: ({ retentionHours }) => retentionHours },
    ({ arn, retentionHours }) => {
      const input = { StreamARN: arn, RetentionPeriodHours: change.value };
      return change.value > retentionHours
        ? context.kinesis().send(new IncreaseStreamRetentionPeriodCommand(input))
        : context.kinesis().send(new DecreaseStreamRetentionPeriodCommand(input));
    },
  );
}

/** A key turns the encryption on or replaces the key, and null turns it off. */
export function saveEncryption(
  context: KinesisContext,
  name: string,
  change: SettingChange<string | null>,
): Promise<void> {
  return saveSetting(
    context,
    name,
    change,
    { label: 'encryption', read: ({ encryptionKeyId }) => encryptionKeyId },
    ({ arn, encryptionKeyId }) =>
      change.value === null
        ? context.kinesis().send(
            new StopStreamEncryptionCommand({
              StreamARN: arn,
              EncryptionType: 'KMS',
              KeyId: encryptionKeyId ?? undefined,
            }),
          )
        : context.kinesis().send(
            new StartStreamEncryptionCommand({
              StreamARN: arn,
              EncryptionType: 'KMS',
              KeyId: change.value,
            }),
          ),
  );
}

/** Each metric stands for itself, so one that was turned on elsewhere meanwhile stays on. */
export async function saveShardLevelMetrics(
  context: KinesisContext,
  name: string,
  { value, loaded }: SettingChange<MetricsName[]>,
): Promise<void> {
  const { arn, shardLevelMetrics: current } = await readStream(context, name);
  const desired = applyListEdit(current, loaded ?? current, value) as MetricsName[];
  const added = desired.filter((metric) => !current.includes(metric));
  const removed = current.filter((metric) => !desired.includes(metric));
  const disable = (metrics: MetricsName[]) =>
    context
      .kinesis()
      .send(new DisableEnhancedMonitoringCommand({ StreamARN: arn, ShardLevelMetrics: metrics }));
  await withRollback(async (onFailure) => {
    if (added.length > 0) {
      await context
        .kinesis()
        .send(new EnableEnhancedMonitoringCommand({ StreamARN: arn, ShardLevelMetrics: added }));
      onFailure(() => disable(added));
    }
    if (removed.length > 0) await disable(removed);
  });
}

export async function saveStreamTags(
  context: KinesisContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  const { arn } = await readStream(context, name);
  await saveTags(await readStreamTags(context, arn), change, {
    remove: (keys) =>
      context.kinesis().send(new UntagResourceCommand({ ResourceARN: arn, TagKeys: keys })),
    set: (tags) => context.kinesis().send(new TagResourceCommand({ ResourceARN: arn, Tags: tags })),
  });
}
