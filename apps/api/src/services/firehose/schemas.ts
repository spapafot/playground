import { z } from 'zod';
import { editBody } from '../shared/edit-body.js';
import { isReservedTagKey, RESERVED_TAG_PREFIX } from '../shared/tags.js';

const NAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;
const NAME_MESSAGE = 'Use letters, numbers, underscores, hyphens and periods';
const MAX_NAME_LENGTH = 64;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ARN_PATTERN = /^arn:/;
const MAX_ARN_LENGTH = 512;
const MAX_BUCKET_LENGTH = 63;
const MAX_PREFIX_LENGTH = 1024;
const MAX_FILE_EXTENSION_LENGTH = 128;
const MAX_TIME_ZONE_LENGTH = 50;
const MAX_BUFFER_SECONDS = 900;
const MIN_BACKUP_BUFFER_SECONDS = 60;
const MAX_BUFFER_MB = 128;
const MAX_LAMBDA_BUFFER_MB = 3;
const MAX_RETRY_SECONDS = 7200;
const MAX_QUERY_LENGTH = 5120;
const MAX_DELIMITER_LENGTH = 100;
const MAX_URL_LENGTH = 1000;
const MAX_ENDPOINT_NAME_LENGTH = 256;
const MAX_ACCESS_KEY_LENGTH = 4096;
const MAX_ATTRIBUTES = 50;
const MAX_ATTRIBUTE_NAME_LENGTH = 256;
const MAX_ATTRIBUTE_VALUE_LENGTH = 1024;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
/** What PutRecordBatch takes. */
const MAX_RECORDS = 500;

const arnSchema = z.string().max(MAX_ARN_LENGTH).regex(ARN_PATTERN, 'Enter an ARN');
const bucketSchema = z.string().min(1).max(MAX_BUCKET_LENGTH);
const retrySecondsSchema = z.number().int().min(0).max(MAX_RETRY_SECONDS);

const s3DeliveryFields = {
  bucket: bucketSchema,
  prefix: z.string().max(MAX_PREFIX_LENGTH),
  errorPrefix: z.string().max(MAX_PREFIX_LENGTH),
  bufferSizeMb: z.number().int().min(1).max(MAX_BUFFER_MB),
  bufferIntervalSeconds: z.number().int().min(0).max(MAX_BUFFER_SECONDS),
  compression: z.enum(['UNCOMPRESSED', 'GZIP', 'ZIP', 'Snappy', 'HADOOP_SNAPPY']),
  kmsKeyArn: arnSchema.nullable(),
};

const deaggregationSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('JSON') }),
  z.object({
    type: z.literal('DELIMITED'),
    delimiter: z.string().min(1).max(MAX_DELIMITER_LENGTH),
  }),
]);

const s3DestinationSchema = z.object({
  type: z.literal('S3'),
  ...s3DeliveryFields,
  fileExtension: z.string().max(MAX_FILE_EXTENSION_LENGTH),
  timeZone: z.string().min(1).max(MAX_TIME_ZONE_LENGTH),
  newLineDelimiter: z.boolean(),
  isPartitioned: z.boolean(),
  partitioningRetrySeconds: retrySecondsSchema.nullable(),
  deaggregation: deaggregationSchema.nullable(),
  partitionQuery: z.string().min(1).max(MAX_QUERY_LENGTH).nullable(),
});

const httpDestinationSchema = z.object({
  type: z.literal('HttpEndpoint'),
  url: z
    .string()
    .max(MAX_URL_LENGTH)
    .regex(/^https:\/\//, 'The URL has to begin with https://'),
  endpointName: z.string().max(MAX_ENDPOINT_NAME_LENGTH),
  accessKey: z.string().max(MAX_ACCESS_KEY_LENGTH).optional(),
  contentEncoding: z.enum(['NONE', 'GZIP']),
  attributes: z
    .array(
      z.object({
        name: z.string().min(1).max(MAX_ATTRIBUTE_NAME_LENGTH),
        value: z.string().max(MAX_ATTRIBUTE_VALUE_LENGTH),
      }),
    )
    .max(MAX_ATTRIBUTES),
  retrySeconds: retrySecondsSchema,
  bufferSizeMb: s3DeliveryFields.bufferSizeMb,
  bufferIntervalSeconds: s3DeliveryFields.bufferIntervalSeconds,
});

const destinationSchema = z.discriminatedUnion('type', [
  s3DestinationSchema,
  httpDestinationSchema,
]);

const transformationSchema = z.object({
  lambda: z
    .object({
      functionArn: arnSchema,
      bufferSizeMb: z.number().min(0).max(MAX_LAMBDA_BUFFER_MB).nullable(),
      bufferIntervalSeconds: z.number().int().min(0).max(MAX_BUFFER_SECONDS).nullable(),
    })
    .nullable(),
  decompressesLogs: z.boolean(),
  extractsMessages: z.boolean(),
});

/** Firehose waits at least a minute before it writes a backup. */
const backupDeliverySchema = z.object({
  ...s3DeliveryFields,
  bufferIntervalSeconds: z.number().int().min(MIN_BACKUP_BUFFER_SECONDS).max(MAX_BUFFER_SECONDS),
});

const backupSchema = z.object({
  mode: z.enum(['Disabled', 'Enabled', 'FailedDataOnly', 'AllData']),
  settings: backupDeliverySchema.nullable(),
});

const encryptionSchema = z.object({
  isEnabled: z.boolean(),
  keyArn: arnSchema.nullable(),
});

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
    message: `A Firehose stream has at most ${MAX_TAGS} tags`,
  });

export const createStreamSchema = z.object({
  name: z.string().max(MAX_NAME_LENGTH).regex(NAME_PATTERN, NAME_MESSAGE),
  roleArn: arnSchema,
  sourceStreamArn: arnSchema.nullable(),
  destination: destinationSchema,
  transformation: transformationSchema,
  backup: backupSchema,
  hasErrorLogging: z.boolean(),
  encryption: encryptionSchema.optional(),
  tags: tagsSchema.optional(),
});

interface SectionBody<Section> {
  value: Section;
  loaded?: { value: Section };
}

/**
 * A section with the one that its form was opened with. That one comes from the page as it was
 * read, so it can have values that a form would not let through. They pass in `value` too while
 * they are the same, so a stored value doesn't block the change of another one.
 */
function sectionSchema<Section extends z.ZodType>(section: Section) {
  const body = editBody({ value: section }, z.object({ value: z.custom<z.infer<Section>>() }));
  return z
    .object({ value: z.unknown(), loaded: z.custom<z.infer<Section>>().optional() })
    .transform(({ value, loaded }): z.input<typeof body> => ({
      value,
      loaded: loaded === undefined ? undefined : { value: loaded },
    }))
    .pipe(body)
    .transform((checked) => {
      // TypeScript can't resolve the fields of a schema that is a type parameter
      const { value, loaded } = checked as unknown as SectionBody<z.infer<Section>>;
      return { value, loaded: loaded?.value };
    });
}

export const transformationChangeSchema = sectionSchema(transformationSchema);
export const destinationChangeSchema = sectionSchema(destinationSchema);
export const backupChangeSchema = sectionSchema(backupSchema);
export const encryptionChangeSchema = sectionSchema(encryptionSchema);
export const errorLoggingChangeSchema = sectionSchema(z.boolean());
export const serviceRoleChangeSchema = sectionSchema(arnSchema);

export const saveTagsSchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

export const putRecordsSchema = z.object({
  records: z.array(z.string().min(1)).min(1).max(MAX_RECORDS),
});

export const createRoleSchema = z.object({
  roleName: z
    .string()
    .regex(ROLE_NAME_PATTERN, 'Use up to 64 letters, numbers and the characters + = , . @ _ -'),
});
