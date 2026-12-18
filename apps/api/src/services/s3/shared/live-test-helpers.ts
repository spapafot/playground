import { expect } from 'vitest';
import { callRoute } from './area-test-context.js';
import { liveApp, uniqueName } from '../../../test/live-emulator.js';

const LIVE_PREFIX = 'lc-s3a';
const POLL_INTERVAL_MS = 300;
const POLL_TIMEOUT_MS = 15_000;

export const liveS3App = liveApp();

/** Calls the live API under /api/s3 and checks the status, showing the body when it differs. */
export async function expectLive<Body>(
  status: number,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<Body> {
  const response = await callRoute(liveS3App, `/api/s3${path}`, method, body);
  expect(response.status, `${method} ${path}: ${JSON.stringify(response.body)}`).toBe(status);
  return response.body as Body;
}

/** A bucket for one test file, for example "lc-s3a-ap-<random>". */
export async function createLiveBucket(area: string, options: object = {}): Promise<string> {
  const name = uniqueName(`${LIVE_PREFIX}-${area}`);
  await expectLive(201, '/buckets', 'POST', { name, ...options });
  return name;
}

/** Best effort, for afterAll: empties and deletes a bucket that may already be gone. */
export async function removeLiveBucket(name: string): Promise<void> {
  await callRoute(liveS3App, `/api/s3/buckets/${name}/empty`, 'POST');
  await callRoute(liveS3App, `/api/s3/buckets/${name}`, 'DELETE');
}

/** Polls until the value passes the check, for resources that settle after a moment. */
export async function waitFor<Value>(
  load: () => Promise<Value>,
  isReady: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  for (;;) {
    const value = await load();
    if (isReady(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

export async function putLiveObject(bucket: string, key: string, text: string): Promise<void> {
  const path = `/api/s3/buckets/${bucket}/object?key=${encodeURIComponent(key)}`;
  const response = await liveS3App.request(path, { method: 'PUT', body: text });
  expect(response.status, `PUT ${path}`).toBe(201);
}
