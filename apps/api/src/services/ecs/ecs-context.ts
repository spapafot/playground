import type { ACMClient } from '@aws-sdk/client-acm';
import type { ApplicationAutoScalingClient } from '@aws-sdk/client-application-auto-scaling';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ECSClient } from '@aws-sdk/client-ecs';
import type { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { ServiceDiscoveryClient } from '@aws-sdk/client-servicediscovery';
import type { STSClient } from '@aws-sdk/client-sts';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { Hono } from 'hono';
import type { EventBridgeContext } from '../eventbridge/eventbridge-context.js';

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
  /** Service auto scaling: the scalable target, its policies and activities. */
  applicationAutoScaling: () => ApplicationAutoScalingClient;
  /** The EC2 module's load balancer and target group functions run on these. */
  ec2: () => EC2Client;
  elbv2: () => ElasticLoadBalancingV2Client;
  elb: () => ElasticLoadBalancingClient;
  acm: () => ACMClient;
  lambda: () => LambdaClient;
  wafv2: () => WAFV2Client;
  apiHost: string;
  /** AWS Cloud Map: the namespaces of Service Connect and the services of service discovery. */
  cloudMap: () => ServiceDiscoveryClient;
  /** The caller's identity, shown on Account settings. */
  sts: () => STSClient;
  /** The EventBridge module's rule functions run on this: scheduled tasks and event capture. */
  eventBridge: EventBridgeContext;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
}

/** The signature of every routes.ts under ecs/<area>/; each defines its full paths. */
export type EcsAreaRoutes = (context: EcsContext) => Hono;
