import {
  GetVectorBucketLoggingCommand,
  PutVectorBucketLoggingCommand,
} from '@aws-sdk/client-s3vectors';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import {
  fromSdkLogging,
  toSdkLogging,
  type ServerAccessLogging,
} from '../shared/server-access-logging.js';

export async function getVectorBucketLogging(
  context: S3AreaContext,
  vectorBucketName: string,
): Promise<ServerAccessLogging | null> {
  const response = await context
    .s3Vectors()
    .send(new GetVectorBucketLoggingCommand({ vectorBucketName }));
  return fromSdkLogging(response.vectorBucketLoggingStatus);
}

/** Turns server access logging on with the given target, or off for null. */
export async function putVectorBucketLogging(
  context: S3AreaContext,
  vectorBucketName: string,
  logging: ServerAccessLogging | null,
): Promise<void> {
  await context.s3Vectors().send(
    new PutVectorBucketLoggingCommand({
      vectorBucketName,
      vectorBucketLoggingStatus: toSdkLogging(logging),
    }),
  );
}
