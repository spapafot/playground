import { vi, type Mock } from 'vitest';

import type { Bucket } from '../../api/types';
import { connectedHealth, errorBody } from '../../test/test-utils';

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;

export interface MockResponse {
  status?: number;
  body?: unknown;
}

export interface MockRequest {
  method: string;
  /** Path with query string, for example "/api/s3/buckets/demo/objects?prefix=". */
  path: string;
  /** Parsed JSON body, the raw body for uploads, or undefined. */
  body: unknown;
  contentType: string | null;
}

export type MockRoute =
  MockResponse | ((request: MockRequest) => MockResponse | Promise<MockResponse>);

export interface MockS3Api {
  fetchMock: Mock;
  /** Every request made so far, in order. */
  requests: MockRequest[];
  /** Requests for one route key, for example "DELETE /api/s3/buckets/demo/objects". */
  requestsTo: (routeKey: string) => MockRequest[];
}

const defaultRoutes: Record<string, MockRoute> = {
  'GET /api/health': { body: connectedHealth },
  'GET /api/services': { body: { services: [] } },
};

function parseBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== 'string') {
    return body ?? undefined;
  }
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

/**
 * Like mockApi from src/test, but routes are keyed by "<METHOD> <path>" and can inspect the
 * request, which S3 needs because one path serves several methods.
 */
export function mockS3Api(routes: Record<string, MockRoute>): MockS3Api {
  const allRoutes = { ...defaultRoutes, ...routes };
  const requests: MockRequest[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request: MockRequest = {
      method: init?.method ?? 'GET',
      path: String(input),
      body: parseBody(init?.body),
      contentType: new Headers(init?.headers).get('Content-Type'),
    };
    requests.push(request);
    const route = allRoutes[`${request.method} ${request.path}`];
    if (!route) {
      const body = errorBody('NOT_MOCKED', `No mock for ${request.method} ${request.path}`);
      return new Response(JSON.stringify(body), { status: HTTP_NOT_FOUND });
    }
    const { status = HTTP_OK, body } = typeof route === 'function' ? await route(request) : route;
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    fetchMock,
    requests,
    requestsTo: (routeKey) =>
      requests.filter((request) => `${request.method} ${request.path}` === routeKey),
  };
}

export function createTestBucket(name: string): Bucket {
  return {
    name,
    region: 'us-east-1',
    creationDate: '2026-11-14T08:41:22.000Z',
    arn: `arn:aws:s3:::${name}`,
  };
}

/** Route that makes BucketGuard pass for a bucket. */
export function bucketRoute(name: string): Record<string, MockRoute> {
  return { [`GET /api/s3/buckets/${name}`]: { body: { bucket: createTestBucket(name) } } };
}
