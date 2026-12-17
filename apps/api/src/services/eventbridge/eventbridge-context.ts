import type { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { SQSClient } from '@aws-sdk/client-sqs';
import type { Hono } from 'hono';

/**
 * What every EventBridge area receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface EventBridgeContext {
  eventbridge: () => EventBridgeClient;
  /** The resource policies of rule targets live in these services. */
  sqs: () => SQSClient;
  sns: () => SNSClient;
  lambda: () => LambdaClient;
  /** Account and region fill in sample events for TestEventPattern. */
  getAccountId: () => Promise<string>;
  region: string;
}

/** The signature of every routes.ts under eventbridge/<area>/; each defines its full paths. */
export type EventBridgeAreaRoutes = (context: EventBridgeContext) => Hono;
