import { z } from 'zod';
import { isReservedTagKey, RESERVED_TAG_PREFIX } from '../shared/tags.js';

const NAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;
const NAME_MESSAGE = 'Use letters, numbers, underscores, hyphens and periods';
const MAX_NAME_LENGTH = 128;
const MIN_RECORD_SIZE_KIB = 1024;
const MAX_RECORD_SIZE_KIB = 10_240;
const MIN_RETENTION_HOURS = 24;
const MAX_RETENTION_HOURS = 8760;
const MAX_KEY_ID_LENGTH = 2048;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_POLICY_LENGTH = 20_480;
const MAX_ITERATOR_LENGTH = 512;
const SEQUENCE_NUMBER_PATTERN = /^(0|([1-9]\d{0,128}))$/;

const nameSchema = z.string().max(MAX_NAME_LENGTH).regex(NAME_PATTERN, NAME_MESSAGE);
const shardCountSchema = z.number().int().min(1);
const recordSizeSchema = z.number().int().min(MIN_RECORD_SIZE_KIB).max(MAX_RECORD_SIZE_KIB);
const recordDistributionSchema = z.enum(['USER_PARTITION_KEY', 'AUTO']);
const capacityModeSchema = z.enum(['ON_DEMAND', 'PROVISIONED']);

const tagsSchema = z
  .record(
    z
      .string()
      .min(1)
      .max(MAX_TAG_KEY_LENGTH)
      .refine((key) => !isReservedTagKey(key), {
        message: `Tag keys can't start with "${RESERVED_TAG_PREFIX}"`,
      }),
    z.string().max(MAX_TAG_VALUE_LENGTH),
  )
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
    message: `A data stream has at most ${MAX_TAGS} tags`,
  });

const newStreamFields = {
  name: nameSchema,
  maxRecordSizeKib: recordSizeSchema.optional(),
  tags: tagsSchema.optional(),
};

export const createStreamSchema = z.discriminatedUnion('capacityMode', [
  z.object({
    ...newStreamFields,
    capacityMode: z.literal('ON_DEMAND'),
    recordDistribution: recordDistributionSchema.optional(),
  }),
  z.object({
    ...newStreamFields,
    capacityMode: z.literal('PROVISIONED'),
    shardCount: shardCountSchema,
  }),
]);

/** One setting with the value that its form was opened with. */
function settingSchema<Value extends z.ZodType, Loaded extends z.ZodType>(
  value: Value,
  loaded: Loaded,
) {
  return z.object({ value, loaded: loaded.optional() });
}

export const capacityModeChangeSchema = settingSchema(capacityModeSchema, capacityModeSchema);
export const shardCountChangeSchema = settingSchema(shardCountSchema, z.number());
export const recordSizeChangeSchema = settingSchema(recordSizeSchema, z.number().nullable());
export const recordDistributionChangeSchema = settingSchema(
  recordDistributionSchema,
  recordDistributionSchema.nullable(),
);
export const retentionChangeSchema = settingSchema(
  z.number().int().min(MIN_RETENTION_HOURS).max(MAX_RETENTION_HOURS),
  z.number(),
);
export const encryptionChangeSchema = settingSchema(
  z.string().min(1).max(MAX_KEY_ID_LENGTH).nullable(),
  z.string().nullable(),
);

const shardLevelMetricsSchema = z.array(
  z.enum([
    'IncomingBytes',
    'IncomingRecords',
    'OutgoingBytes',
    'OutgoingRecords',
    'WriteProvisionedThroughputExceeded',
    'ReadProvisionedThroughputExceeded',
    'IteratorAgeMilliseconds',
  ]),
);
export const shardLevelMetricsChangeSchema = settingSchema(
  shardLevelMetricsSchema,
  shardLevelMetricsSchema,
);

export const saveTagsSchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

export const registerConsumerSchema = z.object({ name: nameSchema });

export const savePolicySchema = z.object({
  policy: z.string().min(1).max(MAX_POLICY_LENGTH),
  loaded: z.string().nullable().optional(),
});

const sequenceNumberSchema = z
  .string()
  .regex(SEQUENCE_NUMBER_PATTERN, 'A sequence number has only digits');
const shardIdSchema = z.string().min(1).max(MAX_NAME_LENGTH);

/** The place to read from: the next iterator, or a shard with a starting position. */
export const readPositionSchema = z.union(
  [
    z.object({ iterator: z.string().min(1).max(MAX_ITERATOR_LENGTH) }),
    z.object({
      shardId: shardIdSchema,
      startingPosition: z.enum(['LATEST', 'TRIM_HORIZON']),
    }),
    z.object({
      shardId: shardIdSchema,
      startingPosition: z.enum(['AT_SEQUENCE_NUMBER', 'AFTER_SEQUENCE_NUMBER']),
      sequenceNumber: sequenceNumberSchema,
    }),
    z.object({
      shardId: shardIdSchema,
      startingPosition: z.literal('AT_TIMESTAMP'),
      timestamp: z.iso.datetime(),
    }),
  ],
  { error: 'Give an iterator, or a shard with a starting position and its value' },
);
