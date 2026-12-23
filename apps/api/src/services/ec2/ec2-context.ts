import type { AutoScalingClient } from '@aws-sdk/client-auto-scaling';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { ECSClient } from '@aws-sdk/client-ecs';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { RDSClient } from '@aws-sdk/client-rds';
import type { Hono } from 'hono';

/**
 * What every EC2 area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the client.
 */
export interface Ec2Context {
  ec2: () => EC2Client;
  /** Application, Network and Gateway Load Balancers, target groups, trust stores. */
  elbv2: () => ElasticLoadBalancingV2Client;
  /** Classic Load Balancers, which have their own API and no ARN. */
  elb: () => ElasticLoadBalancingClient;
  autoScaling: () => AutoScalingClient;
  /** For instance profiles and roles; the IAM module keeps its own client. */
  iam: () => IAMClient;
  /** For the instance Monitoring tab; the CloudWatch module keeps its own client. */
  cloudWatch: () => CloudWatchClient;
  /** For the databases, functions and container services that use a security group. */
  rds: () => RDSClient;
  lambda: () => LambdaClient;
  ecs: () => ECSClient;
}

/** The signature of every routes.ts under ec2/<area>/; mounted at /api/ec2/<area>. */
export type Ec2AreaRoutes = (context: Ec2Context) => Hono;
