import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { PipesClient } from '@aws-sdk/client-pipes';
import type { S3Client } from '@aws-sdk/client-s3';
import type { SchedulerClient } from '@aws-sdk/client-scheduler';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { Hono } from 'hono';

/**
 * What the SNS area routers receive. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface SnsContext {
  sns: () => SNSClient;
  /** The roles that let SNS write delivery status logs. */
  iam: () => IAMClient;
  /** The services that can send to a topic, for its Integrations tab. */
  cloudwatch: () => CloudWatchClient;
  eventbridge: () => EventBridgeClient;
  pipes: () => PipesClient;
  scheduler: () => SchedulerClient;
  s3: () => S3Client;
}

/** The signature of every routes.ts under sns/<area>/; each defines its full paths. */
export type SnsAreaRoutes = (context: SnsContext) => Hono;
