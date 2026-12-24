import { z } from 'zod';
import { KEY_TYPES } from '../dynamodb-expressions.js';
import { policyDocumentSchema } from '../policies/routes.js';

const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 255;
const MAX_KMS_KEY_LENGTH = 2048;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_TAG_COUNT = 50;
const MAX_GLOBAL_INDEXES = 20;
const MAX_LOCAL_INDEXES = 5;
const MAX_PROJECTED_ATTRIBUTES = 100;
const NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;

/** Table and index names share DynamoDB's naming rule. */
export const resourceNameSchema = z
  .string()
  .min(MIN_NAME_LENGTH)
  .max(MAX_NAME_LENGTH)
  .regex(NAME_PATTERN, 'Names use letters, numbers, _, - and .');

export const keyAttributeSchema = z.object({
  name: z.string().min(1).max(MAX_NAME_LENGTH),
  type: z.enum(KEY_TYPES),
});

export const billingModeSchema = z.enum(['PAY_PER_REQUEST', 'PROVISIONED']);
export const capacitySchema = z.number().int().min(1);

export const projectionSchema = z.object({
  projectionType: z.enum(['ALL', 'KEYS_ONLY', 'INCLUDE']).default('ALL'),
  nonKeyAttributes: z
    .array(z.string().min(1).max(MAX_NAME_LENGTH))
    .max(MAX_PROJECTED_ATTRIBUTES)
    .default([]),
});

const hasIncludedAttributes = (input: z.infer<typeof projectionSchema>) =>
  input.projectionType !== 'INCLUDE' || input.nonKeyAttributes.length > 0;
const INCLUDED_ATTRIBUTES_MESSAGE = {
  message: 'An INCLUDE projection needs at least one attribute',
};

export const globalIndexSchema = projectionSchema
  .extend({
    name: resourceNameSchema,
    partitionKey: keyAttributeSchema,
    sortKey: keyAttributeSchema.optional(),
    readCapacity: capacitySchema.optional(),
    writeCapacity: capacitySchema.optional(),
  })
  .refine(hasIncludedAttributes, INCLUDED_ATTRIBUTES_MESSAGE)
  .refine((index) => index.sortKey?.name !== index.partitionKey.name, {
    message: "An index's sort key must differ from its partition key",
  });

const localIndexSchema = projectionSchema
  .extend({ name: resourceNameSchema, sortKey: keyAttributeSchema })
  .refine(hasIncludedAttributes, INCLUDED_ATTRIBUTES_MESSAGE);

const tagsSchema = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
    message: `A table can have at most ${MAX_TAG_COUNT} tags`,
  });

export const encryptionSchema = z
  .object({
    type: z.enum(['AWS_OWNED', 'AWS_MANAGED', 'CUSTOMER_MANAGED']),
    kmsKeyId: z.string().trim().min(1).max(MAX_KMS_KEY_LENGTH).optional(),
  })
  .refine((input) => input.type !== 'CUSTOMER_MANAGED' || input.kmsKeyId !== undefined, {
    message: 'A customer managed key needs kmsKeyId',
  });

const warmThroughputSchema = z.object({
  readUnitsPerSecond: z.number().int().min(1),
  writeUnitsPerSecond: z.number().int().min(1),
});

const hasProvisionedCapacity = (input: {
  billingMode?: string;
  readCapacity?: number;
  writeCapacity?: number;
}) =>
  input.billingMode !== 'PROVISIONED' ||
  (input.readCapacity !== undefined && input.writeCapacity !== undefined);

const PROVISIONED_CAPACITY_MESSAGE = {
  message: 'Provisioned capacity needs readCapacity and writeCapacity',
};

function hasUniqueIndexNames(input: {
  globalIndexes: { name: string }[];
  localIndexes: { name: string }[];
}): boolean {
  const names = [...input.globalIndexes, ...input.localIndexes].map((index) => index.name);
  return new Set(names).size === names.length;
}

export const createTableSchema = z
  .object({
    name: resourceNameSchema,
    partitionKey: keyAttributeSchema,
    sortKey: keyAttributeSchema.optional(),
    billingMode: billingModeSchema.default('PAY_PER_REQUEST'),
    readCapacity: capacitySchema.optional(),
    writeCapacity: capacitySchema.optional(),
    tableClass: z.enum(['STANDARD', 'STANDARD_INFREQUENT_ACCESS']).default('STANDARD'),
    deletionProtection: z.boolean().default(false),
    tags: tagsSchema.default({}),
    globalIndexes: z.array(globalIndexSchema).max(MAX_GLOBAL_INDEXES).default([]),
    localIndexes: z.array(localIndexSchema).max(MAX_LOCAL_INDEXES).default([]),
    encryption: encryptionSchema.default({ type: 'AWS_OWNED' }),
    warmThroughput: warmThroughputSchema.optional(),
    resourcePolicy: policyDocumentSchema.optional(),
  })
  .refine(hasProvisionedCapacity, PROVISIONED_CAPACITY_MESSAGE)
  .refine((input) => input.sortKey?.name !== input.partitionKey.name, {
    message: 'The sort key must differ from the partition key',
  })
  .refine(hasUniqueIndexNames, { message: 'Each index needs a different name' });

export const updateTableSchema = z
  .object({
    billingMode: billingModeSchema.optional(),
    readCapacity: capacitySchema.optional(),
    writeCapacity: capacitySchema.optional(),
    deletionProtection: z.boolean().optional(),
    tableClass: z.enum(['STANDARD', 'STANDARD_INFREQUENT_ACCESS']).optional(),
    encryption: encryptionSchema.optional(),
    warmThroughput: warmThroughputSchema.optional(),
    indexWarmThroughput: z
      .array(warmThroughputSchema.extend({ indexName: resourceNameSchema }))
      .max(MAX_GLOBAL_INDEXES)
      .optional(),
    stream: z
      .object({
        enabled: z.boolean(),
        viewType: z.enum(['KEYS_ONLY', 'NEW_IMAGE', 'OLD_IMAGE', 'NEW_AND_OLD_IMAGES']).optional(),
      })
      .refine((stream) => !stream.enabled || stream.viewType !== undefined, {
        message: 'Turning on a stream needs a viewType',
      })
      .optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Provide at least one setting to change',
  })
  .refine(hasProvisionedCapacity, PROVISIONED_CAPACITY_MESSAGE);

export const timeToLiveSchema = z.object({
  enabled: z.boolean(),
  attributeName: z.string().min(1).max(MAX_NAME_LENGTH),
});

export const tableTagsSchema = z.object({
  tags: tagsSchema,
  /** The tags that the page was opened with. Only the difference is saved. */
  loaded: z.record(z.string(), z.string()).optional(),
});
