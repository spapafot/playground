import {
  DeleteTableBucketMetricsConfigurationCommand,
  GetTableBucketLoggingCommand,
  GetTableBucketMetricsConfigurationCommand,
  PutTableBucketLoggingCommand,
  PutTableBucketMetricsConfigurationCommand,
  PutTableBucketStorageClassCommand,
} from '@aws-sdk/client-s3tables';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { nullWhenMissing } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import {
  fromSdkLogging,
  toSdkLogging,
  type ServerAccessLogging,
} from '../shared/server-access-logging.js';
import {
  isNotFoundException,
  tableBucketArn,
  type TableStorageClass,
} from './table-buckets-service.js';

export async function getTableBucketLogging(
  context: S3AreaContext,
  bucketName: string,
): Promise<ServerAccessLogging | null> {
  const response = await context.s3Tables().send(
    new GetTableBucketLoggingCommand({
      tableBucketARN: await tableBucketArn(context, bucketName),
    }),
  );
  return fromSdkLogging(response.tableBucketLoggingStatus);
}

export async function putTableBucketLogging(
  context: S3AreaContext,
  bucketName: string,
  logging: ServerAccessLogging | null,
  loaded?: ServerAccessLogging | null,
): Promise<void> {
  if (loaded !== undefined) {
    const current = await getTableBucketLogging(context, bucketName);
    assertLoadedState(
      `The server access logging of the table bucket "${bucketName}"`,
      loaded,
      current,
    );
  }
  await context.s3Tables().send(
    new PutTableBucketLoggingCommand({
      tableBucketARN: await tableBucketArn(context, bucketName),
      tableBucketLoggingStatus: toSdkLogging(logging),
    }),
  );
}

/** Request metrics of a table bucket cover the whole bucket: they are on or off. */
export async function hasRequestMetrics(
  context: S3AreaContext,
  bucketName: string,
): Promise<boolean> {
  const tableBucketARN = await tableBucketArn(context, bucketName);
  const configuration = await nullWhenMissing(
    () =>
      context.s3Tables().send(new GetTableBucketMetricsConfigurationCommand({ tableBucketARN })),
    isNotFoundException,
  );
  return configuration !== null;
}

export async function setRequestMetrics(
  context: S3AreaContext,
  bucketName: string,
  isEnabled: boolean,
): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, bucketName);
  const command = isEnabled
    ? new PutTableBucketMetricsConfigurationCommand({ tableBucketARN })
    : new DeleteTableBucketMetricsConfigurationCommand({ tableBucketARN });
  await context.s3Tables().send(command);
}

/** The storage class of new tables; existing tables keep theirs. */
export async function putTableBucketStorageClass(
  context: S3AreaContext,
  bucketName: string,
  storageClass: TableStorageClass,
): Promise<void> {
  await context.s3Tables().send(
    new PutTableBucketStorageClassCommand({
      tableBucketARN: await tableBucketArn(context, bucketName),
      storageClassConfiguration: { storageClass },
    }),
  );
}
