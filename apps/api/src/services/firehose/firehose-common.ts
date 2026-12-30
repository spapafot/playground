import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { FirehoseClient } from '@aws-sdk/client-firehose';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { S3Client } from '@aws-sdk/client-s3';

/** Getters of the clients that the Firehose console needs. */
export interface FirehoseContext {
  firehose: () => FirehoseClient;
  /** For the graphs of a stream. */
  cloudwatch: () => CloudWatchClient;
  /** For the role that Firehose reads and delivers with. */
  iam: () => IAMClient;
  /** For the bucket browser of the forms. */
  s3: () => S3Client;
}

export function isGone(error: unknown): boolean {
  return error instanceof Error && error.name === 'ResourceNotFoundException';
}

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';

export function bucketArn(bucket: string): string {
  return `${BUCKET_ARN_PREFIX}${bucket}`;
}

export function bucketFromArn(arn: string | undefined): string {
  return arn?.slice(BUCKET_ARN_PREFIX.length) ?? '';
}
