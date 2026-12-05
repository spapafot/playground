import { LightsailClient } from '@aws-sdk/client-lightsail';
import { S3Client } from '@aws-sdk/client-s3';
import type { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';
import type { LightsailContext } from './lightsail-context.js';

const HTTP_NO_CONTENT = 204;
const TEST_CLIENT_CONFIG = {
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
};

/**
 * Real SDK clients for unit tests; mock them with aws-sdk-client-mock's
 * mockClient(LightsailClient), which intercepts every instance.
 */
export function createTestLightsailContext(): LightsailContext {
  const lightsail = new LightsailClient(TEST_CLIENT_CONFIG);
  const s3 = new S3Client({ ...TEST_CLIENT_CONFIG, forcePathStyle: true });
  return {
    lightsail: () => lightsail,
    s3: () => s3,
    region: 'us-east-1',
    emulatorHost: '127.0.0.1',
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
  headers: Headers;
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
  return {
    status: response.status,
    body: responseBody as Record<string, unknown> | null,
    headers: response.headers,
  };
}

/** A Lightsail error as the SDK throws it; the emulator answers every client error with 400. */
export function lightsailError(name: string, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}
