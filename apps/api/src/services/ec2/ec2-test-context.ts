import { ACMClient } from '@aws-sdk/client-acm';
import { AutoScalingClient } from '@aws-sdk/client-auto-scaling';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { ECSClient } from '@aws-sdk/client-ecs';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { RbinClient } from '@aws-sdk/client-rbin';
import { RDSClient } from '@aws-sdk/client-rds';
import { S3Client } from '@aws-sdk/client-s3';
import { SNSClient } from '@aws-sdk/client-sns';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { Ec2Context } from './ec2-context.js';

const TEST_REGION = 'us-east-1';

/**
 * A context for unit tests of the area routers. Pair it with mockClient(EC2Client) and the
 * like from aws-sdk-client-mock, which stub every instance, so no request leaves the test.
 */
export function createTestContext(): Ec2Context {
  const ec2 = new EC2Client({ region: TEST_REGION });
  const elbv2 = new ElasticLoadBalancingV2Client({ region: TEST_REGION });
  const elb = new ElasticLoadBalancingClient({ region: TEST_REGION });
  const autoScaling = new AutoScalingClient({ region: TEST_REGION });
  const iam = new IAMClient({ region: TEST_REGION });
  const cloudWatch = new CloudWatchClient({ region: TEST_REGION });
  const rds = new RDSClient({ region: TEST_REGION });
  const lambda = new LambdaClient({ region: TEST_REGION });
  const ecs = new ECSClient({ region: TEST_REGION });
  const acm = new ACMClient({ region: TEST_REGION });
  const sns = new SNSClient({ region: TEST_REGION });
  const wafv2 = new WAFV2Client({ region: TEST_REGION });
  const rbin = new RbinClient({ region: TEST_REGION });
  const s3 = new S3Client({ region: TEST_REGION });
  return {
    ec2: () => ec2,
    elbv2: () => elbv2,
    elb: () => elb,
    autoScaling: () => autoScaling,
    iam: () => iam,
    cloudWatch: () => cloudWatch,
    rds: () => rds,
    lambda: () => lambda,
    ecs: () => ecs,
    acm: () => acm,
    sns: () => sns,
    wafv2: () => wafv2,
    s3: () => s3,
    rbin: () => rbin,
    apiHost: '127.0.0.1',
  };
}

/**
 * Sends a request to an area router and returns the status and the parsed JSON body (null for
 * an empty body). Errors are answered the way the app's onError does, so tests see 404 and 409.
 */
export async function callRoutes(
  routes: Hono,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  const app = new Hono().route('/', routes);
  app.onError((error, context) => {
    const apiError = toApiError(error);
    return context.json(
      { error: { code: apiError.code, message: apiError.message } },
      apiError.status,
    );
  });
  const response = await app.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
