import {
  GetBucketLoggingCommand,
  type LoggingEnabled,
  PutBucketLoggingCommand,
  type TargetObjectKeyFormat,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { S3Context } from '../s3-context.js';

const keyFormatSchema = z.enum(['simple', 'event-time', 'delivery-time']);

const loggingSchema = z.object({
  targetBucket: z.string().min(1),
  targetPrefix: z.string(),
  /** How log objects are named: flat, or partitioned by one of the two dates. */
  keyFormat: keyFormatSchema,
});

export const accessLoggingSchema = z.object({
  /** Null turns logging off. */
  logging: loggingSchema.nullable(),
  /** The setting as the page last read it. */
  loaded: loggingSchema.nullable().optional(),
});

export type AccessLogging = z.infer<typeof loggingSchema>;

function toKeyFormat(format: TargetObjectKeyFormat | undefined): AccessLogging['keyFormat'] {
  if (!format?.PartitionedPrefix) return 'simple';
  return format.PartitionedPrefix.PartitionDateSource === 'DeliveryTime'
    ? 'delivery-time'
    : 'event-time';
}

function toSdkKeyFormat(keyFormat: AccessLogging['keyFormat']): TargetObjectKeyFormat {
  if (keyFormat === 'simple') return { SimplePrefix: {} };
  return {
    PartitionedPrefix: {
      PartitionDateSource: keyFormat === 'delivery-time' ? 'DeliveryTime' : 'EventTime',
    },
  };
}

async function readLogging(
  context: S3Context,
  bucket: string,
): Promise<LoggingEnabled | undefined> {
  const response = await context.s3().send(new GetBucketLoggingCommand({ Bucket: bucket }));
  return response.LoggingEnabled;
}

function toAccessLogging(logging: LoggingEnabled | undefined): AccessLogging | null {
  if (!logging?.TargetBucket) return null;
  return {
    targetBucket: logging.TargetBucket,
    targetPrefix: logging.TargetPrefix ?? '',
    keyFormat: toKeyFormat(logging.TargetObjectKeyFormat),
  };
}

export async function getAccessLogging(
  context: S3Context,
  bucket: string,
): Promise<AccessLogging | null> {
  return toAccessLogging(await readLogging(context, bucket));
}

/** The grants on the log objects stay, which only the AWS CLI and the SDKs can set. */
export async function setAccessLogging(
  context: S3Context,
  bucket: string,
  logging: AccessLogging | null,
  loaded?: AccessLogging | null,
): Promise<void> {
  const stored = await readLogging(context, bucket);
  assertLoadedState(
    `The server access logging of the bucket "${bucket}"`,
    loaded,
    toAccessLogging(stored),
  );
  await context.s3().send(
    new PutBucketLoggingCommand({
      Bucket: bucket,
      // An empty status turns logging off
      BucketLoggingStatus: logging
        ? {
            LoggingEnabled: {
              ...stored,
              TargetBucket: logging.targetBucket,
              TargetPrefix: logging.targetPrefix,
              TargetObjectKeyFormat: toSdkKeyFormat(logging.keyFormat),
            },
          }
        : {},
    }),
  );
}
