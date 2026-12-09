import { AmplifyClient } from '@aws-sdk/client-amplify';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { S3Client } from '@aws-sdk/client-s3';
import { SNSClient } from '@aws-sdk/client-sns';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { AmplifyAreaRoutes, AmplifyContext } from './amplify-context.js';

/** Test helpers for the Amplify area routers; mock the SDK clients with aws-sdk-client-mock. */
export const TEST_EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';
export const TEST_API_PORT = 8787;
const HTTP_NO_CONTENT = 204;

const region = 'us-east-1';
const credentials = { accessKeyId: 'key', secretAccessKey: 'secret' };

export function createTestContext(overrides: Partial<AmplifyContext> = {}): AmplifyContext {
  return {
    amplify: () => new AmplifyClient({ region, credentials }),
    s3: () => new S3Client({ region, credentials }),
    cloudwatch: () => new CloudWatchClient({ region, credentials }),
    sns: () => new SNSClient({ region, credentials }),
    wafv2: () => new WAFV2Client({ region, credentials }),
    emulatorHttp: () => ({ handle: async () => ({}) }) as unknown as NodeHttpHandler,
    emulatorEndpoint: TEST_EMULATOR_ENDPOINT,
    apiPort: TEST_API_PORT,
    ...overrides,
  };
}

/** The area's routes with the error mapping the real app applies. */
export function createTestApp(
  createRoutes: AmplifyAreaRoutes,
  context: AmplifyContext = createTestContext(),
): Hono {
  return new Hono().route('/', createRoutes(context)).onError((error, c) => {
    const apiError = toApiError(error);
    return c.json({ error: { code: apiError.code, message: apiError.message } }, apiError.status);
  });
}

export async function callRoute<Body = Record<string, unknown>>(
  app: Hono,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<{ status: number; body: Body | null }> {
  const response = await app.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody =
    response.status === HTTP_NO_CONTENT ? null : ((await response.json()) as Body);
  return { status: response.status, body: responseBody };
}
