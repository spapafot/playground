import { AccessAnalyzerClient } from '@aws-sdk/client-accessanalyzer';
import { IAMClient } from '@aws-sdk/client-iam';
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts';
import { mockClient } from 'aws-sdk-client-mock';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { IamContext } from './iam-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/** Real SDK clients for unit tests; mockClient(IAMClient) intercepts every instance. */
export function createTestIamContext(): IamContext {
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  const accessAnalyzer = new AccessAnalyzerClient(TEST_CLIENT_CONFIG);
  const sts = new STSClient(TEST_CLIENT_CONFIG);
  return { iam: () => iam, accessAnalyzer: () => accessAnalyzer, sts: () => sts };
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

/** An IAM error as the SDK throws it. */
export function iamError(name: string, status: number, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: status } });
}

/**
 * Answers GetCallerIdentity as the emulator's own user, so tests of the routes that protect
 * Playground's signing identity never reach real STS.
 */
export function mockSigningIdentity(userName = 'emulator'): ReturnType<typeof mockClient> {
  const stsMock = mockClient(STSClient);
  stsMock
    .on(GetCallerIdentityCommand)
    .resolves({ Arn: `arn:aws:iam::000000000000:user/${userName}` });
  return stsMock;
}
