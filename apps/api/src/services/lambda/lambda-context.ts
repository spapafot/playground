import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { RDSClient } from '@aws-sdk/client-rds';
import type { S3Client } from '@aws-sdk/client-s3';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { SQSClient } from '@aws-sdk/client-sqs';
import type { Hono } from 'hono';

/**
 * What every Lambda area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface LambdaContext {
  lambda: () => LambdaClient;
  /** Execution roles, which Create function makes as the console does. */
  iam: () => IAMClient;
  logs: () => CloudWatchLogsClient;
  cloudWatch: () => CloudWatchClient;
  // The services a function reads from or sends to, for the pickers, triggers and destinations
  ec2: () => EC2Client;
  eventBridge: () => EventBridgeClient;
  rds: () => RDSClient;
  s3: () => S3Client;
  sns: () => SNSClient;
  sqs: () => SQSClient;
  /**
   * Fetches a package from the Location URL of GetFunction or GetLayerVersion, by default only
   * up to the size the code editor opens.
   */
  downloadArchive: (location: string, maxBytes?: number) => Promise<Uint8Array>;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
  /** Delay between state checks while a function is being created or updated. */
  pollIntervalMs?: number;
  waitTimeoutMs?: number;
}

/** The signature of every routes.ts under lambda/<area>/; each defines its full paths. */
export type LambdaAreaRoutes = (context: LambdaContext) => Hono;
