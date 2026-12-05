import { IAMClient } from '@aws-sdk/client-iam';
import { KMSClient } from '@aws-sdk/client-kms';
import { PIClient } from '@aws-sdk/client-pi';
import { RDSClient } from '@aws-sdk/client-rds';
import { RDSDataClient } from '@aws-sdk/client-rds-data';
import { S3Client } from '@aws-sdk/client-s3';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { SNSClient } from '@aws-sdk/client-sns';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { RdsContext } from './rds-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};
export const TEST_EMULATOR_HOST = '127.0.0.1';

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's mockClient(XClient),
 * which intercepts every instance.
 */
export function createTestRdsContext(): RdsContext {
  const rds = new RDSClient(TEST_CLIENT_CONFIG);
  const rdsData = new RDSDataClient(TEST_CLIENT_CONFIG);
  const secretsManager = new SecretsManagerClient(TEST_CLIENT_CONFIG);
  const pi = new PIClient(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  const s3 = new S3Client({ ...TEST_CLIENT_CONFIG, forcePathStyle: true });
  const kms = new KMSClient(TEST_CLIENT_CONFIG);
  const sns = new SNSClient(TEST_CLIENT_CONFIG);
  return {
    rds: () => rds,
    rdsData: () => rdsData,
    secretsManager: () => secretsManager,
    pi: () => pi,
    iam: () => iam,
    s3: () => s3,
    kms: () => kms,
    sns: () => sns,
    emulatorHost: TEST_EMULATOR_HOST,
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

/** An RDS fault as the SDK throws it, for mocked rejections. */
export function rdsFault(name: string, httpStatusCode: number, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}
