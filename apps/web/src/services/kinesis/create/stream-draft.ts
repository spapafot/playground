import { type TagDraft, toTagMap } from '../../../utils/tags';
import { MIN_RECORD_SIZE_KIB } from '../fields/stream-rules';
import type { CapacityMode, CreateDataStreamInput, RecordDistribution } from '../kinesis-types';

/** The fields of the create page. Numbers are text, so that a field can be empty while typing. */
export interface StreamDraft {
  name: string;
  capacityMode: CapacityMode;
  shardCount: string;
  recordDistribution: RecordDistribution;
  maxRecordSizeKib: string;
  tags: TagDraft[];
}

export const EMPTY_STREAM_DRAFT: StreamDraft = {
  name: '',
  capacityMode: 'ON_DEMAND',
  shardCount: '1',
  recordDistribution: 'USER_PARTITION_KEY',
  maxRecordSizeKib: String(MIN_RECORD_SIZE_KIB),
  tags: [],
};

export function toCreateInput(draft: StreamDraft): CreateDataStreamInput {
  const { name, capacityMode, recordDistribution } = draft;
  return {
    name,
    capacityMode,
    ...(capacityMode === 'PROVISIONED'
      ? { shardCount: Number(draft.shardCount) }
      : { recordDistribution }),
    maxRecordSizeKib: Number(draft.maxRecordSizeKib),
    tags: toTagMap(draft.tags),
  };
}
