import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { S3Client } from '@aws-sdk/client-s3';
import { S3ControlClient } from '@aws-sdk/client-s3-control';
import { SNSClient } from '@aws-sdk/client-sns';
import { SQSClient } from '@aws-sdk/client-sqs';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { S3Context } from './s3-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's mockClient(S3Client),
 * which intercepts every instance.
 */
export function createTestS3Context(): S3Context {
  const s3 = new S3Client(TEST_CLIENT_CONFIG);
  const s3Control = new S3ControlClient(TEST_CLIENT_CONFIG);
  const sqs = new SQSClient(TEST_CLIENT_CONFIG);
  const sns = new SNSClient(TEST_CLIENT_CONFIG);
  const lambda = new LambdaClient(TEST_CLIENT_CONFIG);
  const iam = new IAMClient(TEST_CLIENT_CONFIG);
  const cloudWatch = new CloudWatchClient(TEST_CLIENT_CONFIG);
  return {
    s3: () => s3,
    s3Control: () => s3Control,
    sqs: () => sqs,
    sns: () => sns,
    lambda: () => lambda,
    iam: () => iam,
    cloudWatch: () => cloudWatch,
    getAccountId: () => Promise.resolve('000000000000'),
    region: 'us-east-1',
    endpoint: 'https://127.0.0.1:9297',
  };
}

/** An S3 error as the SDK throws it. */
export function awsError(name: string, httpStatusCode: number, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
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
