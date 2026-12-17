import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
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
  /** Fetches a deployment package from the Code.Location URL of GetFunction. */
  downloadArchive: (location: string) => Promise<Uint8Array>;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
  /** Delay between state checks while a function is being created or updated. */
  pollIntervalMs?: number;
  waitTimeoutMs?: number;
}

/** The signature of every routes.ts under lambda/<area>/; each defines its full paths. */
export type LambdaAreaRoutes = (context: LambdaContext) => Hono;
