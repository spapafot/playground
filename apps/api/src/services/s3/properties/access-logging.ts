import {
  GetBucketLoggingCommand,
  PutBucketLoggingCommand,
  type TargetObjectKeyFormat,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import type { S3Context } from '../s3-context.js';

const keyFormatSchema = z.enum(['simple', 'event-time', 'delivery-time']);

export const accessLoggingSchema = z.object({
  logging: z
    .object({
      targetBucket: z.string().min(1),
      targetPrefix: z.string(),
      /** How log objects are named: flat, or partitioned by one of the two dates. */
      keyFormat: keyFormatSchema,
    })
    .nullable(),
});

export type AccessLogging = NonNullable<z.infer<typeof accessLoggingSchema>['logging']>;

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

export async function getAccessLogging(
  context: S3Context,
  bucket: string,
): Promise<AccessLogging | null> {
  const response = await context.s3().send(new GetBucketLoggingCommand({ Bucket: bucket }));
  const logging = response.LoggingEnabled;
  if (!logging?.TargetBucket) return null;
  return {
    targetBucket: logging.TargetBucket,
    targetPrefix: logging.TargetPrefix ?? '',
    keyFormat: toKeyFormat(logging.TargetObjectKeyFormat),
  };
}

export async function setAccessLogging(
  context: S3Context,
  bucket: string,
  logging: AccessLogging | null,
): Promise<void> {
  await context.s3().send(
    new PutBucketLoggingCommand({
      Bucket: bucket,
      // An empty status turns logging off
      BucketLoggingStatus: logging
        ? {
            LoggingEnabled: {
              TargetBucket: logging.targetBucket,
              TargetPrefix: logging.targetPrefix,
              TargetObjectKeyFormat: toSdkKeyFormat(logging.keyFormat),
            },
          }
        : {},
    }),
  );
}
