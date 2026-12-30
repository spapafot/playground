import { parseWholeNumber } from '../../../utils/duration';

const KIB_PER_MIB = 1024;
/** What one shard takes and gives in a second. */
export const SHARD_WRITE_MIB = 1;
export const SHARD_WRITE_RECORDS = 1000;
export const SHARD_READ_MIB = 2;

export const MAX_AVERAGE_SIZE_KIB = 1024;

export interface ShardEstimateDraft {
  recordsPerSecond: string;
  averageSizeKib: string;
  consumers: string;
}

export const DEFAULT_ESTIMATE: ShardEstimateDraft = {
  recordsPerSecond: '1',
  averageSizeKib: '1024',
  consumers: '1',
};

export type ShardEstimateErrors = Partial<Record<keyof ShardEstimateDraft, string>>;

export interface ShardEstimate {
  errors: ShardEstimateErrors;
  /** Undefined while a field is not valid. */
  totalSizeKib: number | undefined;
  shards: number | undefined;
}

function positive(text: string): number | null {
  const number = parseWholeNumber(text);
  return number === null || number < 1 ? null : number;
}

/** The larger need decides: written size, written records, or the size that all consumers read. */
export function estimateShards(draft: ShardEstimateDraft): ShardEstimate {
  const records = positive(draft.recordsPerSecond);
  const size = positive(draft.averageSizeKib);
  const consumers = positive(draft.consumers);
  const errors: ShardEstimateErrors = {
    ...(records === null && { recordsPerSecond: 'Enter a whole number of 1 or more.' }),
    ...((size === null || size > MAX_AVERAGE_SIZE_KIB) && {
      averageSizeKib: `Enter a whole number from 1 to ${MAX_AVERAGE_SIZE_KIB}.`,
    }),
    ...(consumers === null && { consumers: 'Enter a whole number of 1 or more.' }),
  };
  if (records === null || size === null || errors.averageSizeKib) {
    return { errors, totalSizeKib: undefined, shards: undefined };
  }
  const totalSizeKib = records * size;
  if (consumers === null) return { errors, totalSizeKib, shards: undefined };
  const writtenMib = totalSizeKib / KIB_PER_MIB;
  return {
    errors,
    totalSizeKib,
    shards: Math.ceil(
      Math.max(
        writtenMib / SHARD_WRITE_MIB,
        records / SHARD_WRITE_RECORDS,
        (writtenMib * consumers) / SHARD_READ_MIB,
      ),
    ),
  };
}
