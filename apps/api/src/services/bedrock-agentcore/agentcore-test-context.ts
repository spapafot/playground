import { BedrockAgentCoreClient } from '@aws-sdk/client-bedrock-agentcore';
import { BedrockAgentCoreControlClient } from '@aws-sdk/client-bedrock-agentcore-control';
import { ECRClient } from '@aws-sdk/client-ecr';
import { IAMClient } from '@aws-sdk/client-iam';
import { S3Client } from '@aws-sdk/client-s3';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { AgentCoreContext } from './agentcore-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/** Real SDK clients for unit tests; mock them with aws-sdk-client-mock's mockClient(XClient). */
export function createTestAgentCoreContext(): AgentCoreContext {
  const control = new BedrockAgentCoreControlClient(TEST_CLIENT_CONFIG);
  const data = new BedrockAgentCoreClient(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  const ecr = new ECRClient(TEST_CLIENT_CONFIG);
  const s3 = new S3Client({ ...TEST_CLIENT_CONFIG, forcePathStyle: true });
  const secrets = new SecretsManagerClient(TEST_CLIENT_CONFIG);
  return {
    control: () => control,
    data: () => data,
    iam: () => iam,
    ecr: () => ecr,
    s3: () => s3,
    secrets: () => secrets,
  };
}

/** Adds the app's error mapping, so a test sees the status the web would (404, 409, 501). */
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
