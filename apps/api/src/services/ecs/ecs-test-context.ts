import { ACMClient } from '@aws-sdk/client-acm';
import { ApplicationAutoScalingClient } from '@aws-sdk/client-application-auto-scaling';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { EC2Client } from '@aws-sdk/client-ec2';
import {
  CreateServiceCommand,
  DescribeServicesCommand,
  ECSClient,
  type Service,
} from '@aws-sdk/client-ecs';
import { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { ServiceDiscoveryClient } from '@aws-sdk/client-servicediscovery';
import { STSClient } from '@aws-sdk/client-sts';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { AwsClientStub } from 'aws-sdk-client-mock';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import { createTestContext } from '../eventbridge/eventbridge-test-context.js';
import type { EcsContext } from './ecs-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
  // A command that a test forgot to mock fails here instead of reaching AWS
  endpoint: 'http://127.0.0.1:1',
  maxAttempts: 1,
};

/** A create looks the service name up first, so the mock answers the service only after it. */
export function answerServiceAfterCreate(
  ecsMock: AwsClientStub<ECSClient>,
  service: Service,
): void {
  ecsMock.on(DescribeServicesCommand).callsFake(() => ({
    services: ecsMock.commandCalls(CreateServiceCommand).length > 0 ? [service] : [],
  }));
}

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's mockClient(ECSClient),
 * which intercepts every instance.
 */
export function createTestEcsContext(): EcsContext {
  const ecs = new ECSClient(TEST_CLIENT_CONFIG);
  const logs = new CloudWatchLogsClient(TEST_CLIENT_CONFIG);
  const cloudWatch = new CloudWatchClient(TEST_CLIENT_CONFIG);
  const applicationAutoScaling = new ApplicationAutoScalingClient(TEST_CLIENT_CONFIG);
  const ec2 = new EC2Client(TEST_CLIENT_CONFIG);
  const elbv2 = new ElasticLoadBalancingV2Client(TEST_CLIENT_CONFIG);
  const elb = new ElasticLoadBalancingClient(TEST_CLIENT_CONFIG);
  const acm = new ACMClient(TEST_CLIENT_CONFIG);
  const lambda = new LambdaClient(TEST_CLIENT_CONFIG);
  const wafv2 = new WAFV2Client(TEST_CLIENT_CONFIG);
  const cloudMap = new ServiceDiscoveryClient(TEST_CLIENT_CONFIG);
  const sts = new STSClient(TEST_CLIENT_CONFIG);
  const eventbridge = new EventBridgeClient(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  return {
    ecs: () => ecs,
    logs: () => logs,
    cloudWatch: () => cloudWatch,
    applicationAutoScaling: () => applicationAutoScaling,
    ec2: () => ec2,
    elbv2: () => elbv2,
    elb: () => elb,
    acm: () => acm,
    lambda: () => lambda,
    wafv2: () => wafv2,
    apiHost: '127.0.0.1',
    cloudMap: () => cloudMap,
    sts: () => sts,
    eventBridge: {
      ...createTestContext(),
      eventbridge: () => eventbridge,
      iam: () => iam,
      logs: () => logs,
    },
    region: 'us-east-1',
  };
}

/** Adds the app's error mapping, so a test sees the status the web would (404, 409). */
export function withApiErrors(routes: Hono): Hono {
  routes.onError((error, c) => {
    const apiError = toApiError(error);
    return c.json({ error: { code: apiError.code, message: apiError.message } }, apiError.status);
  });
  return routes;
}

export interface RouteResponse {
  status: number;
  body: Record<string, unknown> | null;
}

/** Calls a route with an optional JSON body; a 204 answers with a null body. */
export async function callRoute(
  routes: Hono,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<RouteResponse> {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody as Record<string, unknown> | null };
}

/** An ECS error as the SDK throws it; the emulator answers every client error with 400. */
export function ecsError(name: string, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}
