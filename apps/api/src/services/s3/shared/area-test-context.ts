import { AccessAnalyzerClient } from '@aws-sdk/client-accessanalyzer';
import { IAMClient } from '@aws-sdk/client-iam';
import { S3Client } from '@aws-sdk/client-s3';
import { S3ControlClient } from '@aws-sdk/client-s3-control';
import { S3FilesClient } from '@aws-sdk/client-s3files';
import { S3TablesClient } from '@aws-sdk/client-s3tables';
import { S3VectorsClient } from '@aws-sdk/client-s3vectors';
import type { Hono } from 'hono';
import { toApiError } from '../../../emulator/errors.js';
import type { S3AreaContext } from './s3-area-context.js';

export const TEST_ACCOUNT_ID = '000000000000';
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/** Real SDK clients for unit tests; aws-sdk-client-mock's mockClient intercepts every instance. */
export function createTestAreaContext(): S3AreaContext {
  const s3 = new S3Client(TEST_CLIENT_CONFIG);
  const s3Control = new S3ControlClient(TEST_CLIENT_CONFIG);
  const s3Tables = new S3TablesClient(TEST_CLIENT_CONFIG);
  const s3Vectors = new S3VectorsClient(TEST_CLIENT_CONFIG);
  const s3Files = new S3FilesClient(TEST_CLIENT_CONFIG);
  const accessAnalyzer = new AccessAnalyzerClient(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  return {
    s3: () => s3,
    s3Control: () => s3Control,
    s3Tables: () => s3Tables,
    s3Vectors: () => s3Vectors,
    s3Files: () => s3Files,
    accessAnalyzer: () => accessAnalyzer,
    iam: () => iam,
    accountId: async () => TEST_ACCOUNT_ID,
    region: 'us-east-1',
  };
}

/** Adds the app's error mapping, so a test sees the status the web would (404, 409). */
export function withApiErrors(routes: Hono): Hono {
  routes.onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });
  return routes;
}

export interface RouteResponse {
  status: number;
  body: Record<string, unknown> | null;
}

/** Calls a route (or the live app) with an optional JSON body; a 204 answers with a null body. */
export async function callRoute(
  routes: Pick<Hono, 'request'>,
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

/** An AWS error as the SDK throws it. */
export function awsError(name: string, httpStatusCode = HTTP_BAD_REQUEST, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}
