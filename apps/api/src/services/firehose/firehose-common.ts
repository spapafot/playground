import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { FirehoseClient } from '@aws-sdk/client-firehose';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { KinesisClient } from '@aws-sdk/client-kinesis';
import type { KMSClient } from '@aws-sdk/client-kms';
import type { S3Client } from '@aws-sdk/client-s3';

/** Getters of the clients that the Firehose console needs. */
export interface FirehoseContext {
  firehose: () => FirehoseClient;
  /** For the graphs of a stream. */
  cloudwatch: () => CloudWatchClient;
  /** For the role that Firehose reads and delivers with. */
  iam: () => IAMClient;
  /** For the bucket browser of the forms, and for the key of a bucket. */
  s3: () => S3Client;
  /** For the key of the source, which the role has to use. */
  kinesis: () => KinesisClient;
  kms: () => KMSClient;
}

export function isGone(error: unknown): boolean {
  return error instanceof Error && error.name === 'ResourceNotFoundException';
}

const HTTP_BAD_REQUEST = 400;

export function badRequest(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ValidationException',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';

export function bucketArn(bucket: string): string {
  return `${BUCKET_ARN_PREFIX}${bucket}`;
}

export function bucketFromArn(arn: string | undefined): string {
  return arn?.slice(BUCKET_ARN_PREFIX.length) ?? '';
}
