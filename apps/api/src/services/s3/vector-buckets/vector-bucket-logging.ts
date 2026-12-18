import {
  GetVectorBucketLoggingCommand,
  PutVectorBucketLoggingCommand,
} from '@aws-sdk/client-s3vectors';
import { z } from 'zod';
import type { S3AreaContext } from '../shared/s3-area-context.js';

export const vectorLoggingSchema = z.object({
  targetBucket: z.string().min(1),
  targetPrefix: z.string(),
  /** Which date S3 puts in the log object keys. */
  partitionDateSource: z.enum(['EventTime', 'DeliveryTime']),
});

export const vectorLoggingBodySchema = z.object({ logging: vectorLoggingSchema.nullable() });

export type VectorBucketLogging = z.infer<typeof vectorLoggingSchema>;

export async function getVectorBucketLogging(
  context: S3AreaContext,
  vectorBucketName: string,
): Promise<VectorBucketLogging | null> {
  const response = await context
    .s3Vectors()
    .send(new GetVectorBucketLoggingCommand({ vectorBucketName }));
  const enabled = response.vectorBucketLoggingStatus?.loggingEnabled;
  if (!enabled?.targetBucket) return null;
  return {
    targetBucket: enabled.targetBucket,
    targetPrefix: enabled.targetPrefix ?? '',
    partitionDateSource:
      enabled.targetObjectKeyFormat?.partitionedPrefix?.partitionDateSource ?? 'EventTime',
  };
}

/** Turns server access logging on with the given target, or off for null. */
export async function putVectorBucketLogging(
  context: S3AreaContext,
  vectorBucketName: string,
  logging: VectorBucketLogging | null,
): Promise<void> {
  await context.s3Vectors().send(
    new PutVectorBucketLoggingCommand({
      vectorBucketName,
      vectorBucketLoggingStatus: logging
        ? {
            loggingEnabled: {
              targetBucket: logging.targetBucket,
              targetPrefix: logging.targetPrefix,
              targetObjectKeyFormat: {
                partitionedPrefix: { partitionDateSource: logging.partitionDateSource },
              },
            },
          }
        : {},
    }),
  );
}
