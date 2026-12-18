import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { S3Client } from '@aws-sdk/client-s3';
import type { S3ControlClient } from '@aws-sdk/client-s3-control';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { SQSClient } from '@aws-sdk/client-sqs';
import type { Hono } from 'hono';

/**
 * What every S3 area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface S3Context {
  s3: () => S3Client;
  /** Bucket tags, which S3's own API refuses to change on a bucket with ABAC. */
  s3Control: () => S3ControlClient;
  /** Event notification destinations, whose policies have to let S3 deliver. */
  sqs: () => SQSClient;
  sns: () => SNSClient;
  lambda: () => LambdaClient;
  /** The roles replication rules run under. */
  iam: () => IAMClient;
  /** The request metrics of a bucket. */
  cloudWatch: () => CloudWatchClient;
  getAccountId: () => Promise<string>;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
  /** Where the emulator answers, for example https://127.0.0.1:9297. */
  endpoint: string;
}

/** The signature of every routes.ts under s3/<area>/; each defines its full paths. */
export type S3AreaRoutes = (context: S3Context) => Hono;
