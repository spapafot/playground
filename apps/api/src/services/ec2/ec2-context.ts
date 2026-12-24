import type { ACMClient } from '@aws-sdk/client-acm';
import type { AutoScalingClient } from '@aws-sdk/client-auto-scaling';
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import type { ECSClient } from '@aws-sdk/client-ecs';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { RbinClient } from '@aws-sdk/client-rbin';
import type { RDSClient } from '@aws-sdk/client-rds';
import type { S3Client } from '@aws-sdk/client-s3';
import type { SNSClient } from '@aws-sdk/client-sns';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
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
  /** For certificates imported in a listener form. */
  acm: () => ACMClient;
  /** For the topics of Auto Scaling notifications. */
  sns: () => SNSClient;
  /** For the web ACL that protects an Application Load Balancer. */
  wafv2: () => WAFV2Client;
  /** For the CA bundles and revocation lists of trust stores. */
  s3: () => S3Client;
  /** The retention rules of the Recycle Bin, which have an API of their own. */
  rbin: () => RbinClient;
  /** The address the API listens on; in a container it is not a loopback one. */
  apiHost: string;
}

/** The signature of every routes.ts under ec2/<area>/; mounted at /api/ec2/<area>. */
export type Ec2AreaRoutes = (context: Ec2Context) => Hono;
