import { parseWholeNumber } from '../../../utils/duration';
import type { DataStream, StreamLimits } from '../kinesis-types';

const NAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;
export const MAX_NAME_LENGTH = 128;

export const MIN_RECORD_SIZE_KIB = 1024;
export const MAX_RECORD_SIZE_KIB = 10_240;

/** Kinesis takes at most double the number of open shards in one update, and at least half. */
const SHARD_UPDATE_FACTOR = 2;

/** For streams and for consumers, which have the same rules. */
export function findNameError(name: string, resource: string): string | undefined {
  if (!name) return `Enter a name for the ${resource}.`;
  if (name.length > MAX_NAME_LENGTH) {
    return `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  return NAME_PATTERN.test(name)
    ? undefined
    : 'Use only letters, numbers, underscores, hyphens and periods.';
}

export function findRecordSizeError(size: string): string | undefined {
  const kibibytes = parseWholeNumber(size);
  const isAllowed =
    kibibytes !== null && kibibytes >= MIN_RECORD_SIZE_KIB && kibibytes <= MAX_RECORD_SIZE_KIB;
  return isAllowed
    ? undefined
    : `Enter a whole number from ${MIN_RECORD_SIZE_KIB} to ${MAX_RECORD_SIZE_KIB}.`;
}

/** How many shards a stream can have. The maximum is unknown when the quota can't be read. */
export interface ShardRange {
  min: number;
  max: number | undefined;
  quota: number | undefined;
}

export function shardRangeOfNewStream(limits: StreamLimits | undefined): ShardRange {
  return {
    min: 1,
    max: limits && Math.max(limits.shardLimit - limits.openShardCount, 0),
    quota: limits?.shardLimit,
  };
}

export function shardRangeOfStream(
  stream: Pick<DataStream, 'openShardCount'>,
  limits: StreamLimits | undefined,
): ShardRange {
  const double = stream.openShardCount * SHARD_UPDATE_FACTOR;
  return {
    min: Math.ceil(stream.openShardCount / SHARD_UPDATE_FACTOR),
    max: limits
      ? Math.min(double, limits.shardLimit - limits.openShardCount + stream.openShardCount)
      : double,
    quota: limits?.shardLimit,
  };
}

export function findShardCountError(count: string, { min, max }: ShardRange): string | undefined {
  const shards = parseWholeNumber(count);
  if (shards !== null && shards >= min && (max === undefined || shards <= max)) return undefined;
  if (max === undefined) return `Enter a whole number of ${min} or more.`;
  return max < min
    ? 'The account has no shards left. Delete a stream or reduce its shards.'
    : `Enter a whole number from ${min} to ${max}.`;
}
