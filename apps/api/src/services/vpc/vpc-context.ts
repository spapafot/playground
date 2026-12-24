import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { Hono } from 'hono';

/**
 * What every VPC area router receives. The getters return clients that are rebuilt after an
 * emulator restart, so call them per request instead of keeping a client.
 */
export interface VpcContext {
  ec2: () => EC2Client;
  /** For the roles that let VPC Flow Logs write to CloudWatch Logs. */
  iam: () => IAMClient;
  /** For the load balancers an endpoint service stands on. */
  elbv2: () => ElasticLoadBalancingV2Client;
}

/** The signature of every routes.ts under vpc/<area>/; mounted at /api/vpc/<area>. */
export type VpcAreaRoutes = (context: VpcContext) => Hono;
