import type { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { SchedulerClient } from '@aws-sdk/client-scheduler';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { SQSClient } from '@aws-sdk/client-sqs';
import type { Hono } from 'hono';

/**
 * What every EventBridge area receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface EventBridgeContext {
  eventbridge: () => EventBridgeClient;
  scheduler: () => SchedulerClient;
  /** The resource policies of rule targets live in these services. */
  sqs: () => SQSClient;
  sns: () => SNSClient;
  lambda: () => LambdaClient;
  /** Roles for rules, schedules and pipes. */
  iam: () => IAMClient;
  /** Account and region fill in sample events for TestEventPattern. */
  getAccountId: () => Promise<string>;
  region: string;
}

/** The signature of every routes.ts under eventbridge/<area>/; each defines its full paths. */
export type EventBridgeAreaRoutes = (context: EventBridgeContext) => Hono;
