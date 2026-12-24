import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { IAMClient } from '@aws-sdk/client-iam';
import { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { VpcContext } from './vpc-context.js';

/**
 * A context for unit tests of the area routers. Pair it with mockClient(EC2Client) from
 * aws-sdk-client-mock, which stubs every instance, so no request leaves the test.
 */
export function createTestContext(): VpcContext {
  const ec2 = new EC2Client({ region: 'us-east-1' });
  const iam = new IAMClient({ region: 'us-east-1' });
  const elbv2 = new ElasticLoadBalancingV2Client({ region: 'us-east-1' });
  return { ec2: () => ec2, iam: () => iam, elbv2: () => elbv2 };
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
