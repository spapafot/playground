import { BedrockClient } from '@aws-sdk/client-bedrock';
import { BedrockAgentClient } from '@aws-sdk/client-bedrock-agent';
import { BedrockAgentRuntimeClient } from '@aws-sdk/client-bedrock-agent-runtime';
import { BedrockDataAutomationClient } from '@aws-sdk/client-bedrock-data-automation';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import { S3Client } from '@aws-sdk/client-s3';
import { S3VectorsClient } from '@aws-sdk/client-s3vectors';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { BedrockContext } from './bedrock-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's mockClient(XClient),
 * which intercepts every instance.
 */
export function createTestBedrockContext(): BedrockContext {
  const bedrock = new BedrockClient(TEST_CLIENT_CONFIG);
  const runtime = new BedrockRuntimeClient(TEST_CLIENT_CONFIG);
  const agent = new BedrockAgentClient(TEST_CLIENT_CONFIG);
  const agentRuntime = new BedrockAgentRuntimeClient(TEST_CLIENT_CONFIG);
  const dataAutomation = new BedrockDataAutomationClient(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  const s3 = new S3Client({ ...TEST_CLIENT_CONFIG, forcePathStyle: true });
  const s3Vectors = new S3VectorsClient(TEST_CLIENT_CONFIG);
  const logs = new CloudWatchLogsClient(TEST_CLIENT_CONFIG);
  return {
    bedrock: () => bedrock,
    runtime: () => runtime,
    agent: () => agent,
    agentRuntime: () => agentRuntime,
    dataAutomation: () => dataAutomation,
    iam: () => iam,
    s3: () => s3,
    s3Vectors: () => s3Vectors,
    logs: () => logs,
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
