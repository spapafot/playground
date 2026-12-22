import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { ECSClient } from '@aws-sdk/client-ecs';
import type { STSClient } from '@aws-sdk/client-sts';
import type { Hono } from 'hono';

/**
 * What every ECS area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface EcsContext {
  ecs: () => ECSClient;
  /**
   * The awslogs log groups the create pages make, as the console's log auto-configuration does,
   * and the container logs in them.
   */
  logs: () => CloudWatchLogsClient;
  /** The metrics ECS and Container Insights publish. */
  cloudWatch: () => CloudWatchClient;
  /** The caller's identity, shown on Account settings. */
  sts: () => STSClient;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
}

/** The signature of every routes.ts under ecs/<area>/; each defines its full paths. */
export type EcsAreaRoutes = (context: EcsContext) => Hono;
