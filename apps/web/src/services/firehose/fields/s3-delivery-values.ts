import type { FieldTexts } from '../../../utils/edited-form';
import { COMPRESSION_LABELS, formatSeconds } from '../firehose-format';
import type { Compression, S3Delivery } from '../firehose-types';
import { findKeyArnError } from './kms-key-arn';
import { findNumberError, type NumberRange } from './number-range';

const BUCKET_URI_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/?$/;
export const MAX_PREFIX_LENGTH = 1024;
/** Marks an expression that Firehose fills in, for example "!{timestamp:yyyy}". */
const EXPRESSION_START = '!{';
export const ERROR_TYPE_EXPRESSION = '!{firehose:error-output-type}';
export const ERROR_PREFIX_ERROR = `A bucket prefix with expressions needs an error output prefix with ${ERROR_TYPE_EXPRESSION}.`;

/** The settings that a delivery and a backup have in common, as typed. */
export interface S3DeliveryValues {
  bucketUri: string;
  prefix: string;
  errorPrefix: string;
  bufferSizeMb: string;
  bufferIntervalSeconds: string;
  compression: Compression;
  usesKmsKey: boolean;
  kmsKeyArn: string;
}

export type S3DeliveryErrors = Partial<Record<keyof S3DeliveryValues, string>>;

export interface BufferLimits {
  size: NumberRange;
  interval: NumberRange;
}

export const DELIVERY_LIMITS: BufferLimits = {
  size: { min: 1, max: 128 },
  interval: { min: 0, max: 900 },
};
export const PARTITIONED_LIMITS: BufferLimits = {
  size: { min: 64, max: 128 },
  interval: { min: 60, max: 900 },
};
export const BACKUP_LIMITS: BufferLimits = {
  size: { min: 1, max: 128 },
  interval: { min: 60, max: 900 },
};
export const DEFAULT_BUFFER_SIZE = '5';
export const PARTITIONED_BUFFER_SIZE = '128';
export const DEFAULT_BUFFER_INTERVAL = '300';

export const NEW_S3_DELIVERY: Readonly<S3DeliveryValues> = {
  bucketUri: '',
  prefix: '',
  errorPrefix: '',
  bufferSizeMb: DEFAULT_BUFFER_SIZE,
  bufferIntervalSeconds: DEFAULT_BUFFER_INTERVAL,
  compression: 'UNCOMPRESSED',
  usesKmsKey: false,
  kmsKeyArn: '',
};

export function toS3DeliveryValues(settings: S3Delivery): S3DeliveryValues {
  return {
    bucketUri: `s3://${settings.bucket}`,
    prefix: settings.prefix,
    errorPrefix: settings.errorPrefix,
    bufferSizeMb: String(settings.bufferSizeMb),
    bufferIntervalSeconds: String(settings.bufferIntervalSeconds),
    compression: settings.compression,
    usesKmsKey: settings.kmsKeyArn !== null,
    kmsKeyArn: settings.kmsKeyArn ?? '',
  };
}

function bucketOf(uri: string): string | undefined {
  return BUCKET_URI_PATTERN.exec(uri.trim())?.[1];
}

/** Call it only for values without an error. */
export function toS3Delivery(values: S3DeliveryValues): S3Delivery {
  return {
    bucket: bucketOf(values.bucketUri) ?? '',
    prefix: values.prefix,
    errorPrefix: values.errorPrefix,
    bufferSizeMb: Number(values.bufferSizeMb),
    bufferIntervalSeconds: Number(values.bufferIntervalSeconds),
    compression: values.compression,
    kmsKeyArn: values.usesKmsKey ? values.kmsKeyArn.trim() : null,
  };
}

function findBucketError(uri: string): string | undefined {
  if (!uri.trim()) return 'Choose a bucket or enter its URI.';
  return bucketOf(uri)
    ? undefined
    : 'Enter the URI of a bucket without a path, for example s3://my-bucket.';
}

function findLengthError(prefix: string): string | undefined {
  return prefix.length > MAX_PREFIX_LENGTH
    ? `A prefix can have up to ${MAX_PREFIX_LENGTH} characters.`
    : undefined;
}

function findErrorPrefixError({ prefix, errorPrefix }: S3DeliveryValues): string | undefined {
  const needsErrorType =
    prefix.includes(EXPRESSION_START) && !errorPrefix.includes(ERROR_TYPE_EXPRESSION);
  return needsErrorType ? ERROR_PREFIX_ERROR : findLengthError(errorPrefix);
}

export function findS3DeliveryErrors(
  values: S3DeliveryValues,
  limits: BufferLimits,
): S3DeliveryErrors {
  return {
    bucketUri: findBucketError(values.bucketUri),
    prefix: findLengthError(values.prefix),
    errorPrefix: findErrorPrefixError(values),
    bufferSizeMb: findNumberError(values.bufferSizeMb, limits.size),
    bufferIntervalSeconds: findNumberError(values.bufferIntervalSeconds, limits.interval),
    kmsKeyArn: values.usesKmsKey ? findKeyArnError(values.kmsKeyArn) : undefined,
  };
}

/** The fields that an error is about, when they are more than the one with its name. */
export const S3_DELIVERY_ERROR_SOURCES = {
  errorPrefix: ['prefix', 'errorPrefix'],
  kmsKeyArn: ['usesKmsKey', 'kmsKeyArn'],
} as const satisfies Partial<Record<keyof S3DeliveryValues, readonly (keyof S3DeliveryValues)[]>>;

export function describeS3Delivery(values: S3DeliveryValues): FieldTexts {
  return {
    'S3 bucket': values.bucketUri,
    'S3 bucket prefix': values.prefix,
    'S3 bucket error output prefix': values.errorPrefix,
    'Buffer size': `${values.bufferSizeMb} MiB`,
    'Buffer interval': formatSeconds(values.bufferIntervalSeconds),
    'Compression for data records': COMPRESSION_LABELS[values.compression],
    'Encryption for data records': values.usesKmsKey
      ? values.kmsKeyArn
      : 'Encryption setting of the S3 bucket',
  };
}
