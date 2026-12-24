import { render, screen, within, type RenderResult } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, vi, type Mock } from 'vitest';

import type { Health } from '../api/types';
import { App } from '../App';

const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;

export interface MockApiResponse {
  status?: number;
  /** Omit for responses without a body, such as 204. */
  body?: unknown;
}

export interface MockApiRequest {
  method: string;
  path: string;
  /** Parsed JSON request body, or undefined when the request had none. */
  body: unknown;
}

type MockApiRoute =
  MockApiResponse | ((request: MockApiRequest) => MockApiResponse | Promise<MockApiResponse>);

export const connectedHealth: Health = {
  status: 'connected',
  endpoint: 'https://127.0.0.1:9297',
  region: 'us-east-1',
  accountId: '000000000000',
  error: null,
};

export const disconnectedHealth: Health = {
  status: 'disconnected',
  endpoint: 'https://127.0.0.1:9297',
  region: 'us-east-1',
  accountId: null,
  error: 'connect ECONNREFUSED 127.0.0.1:9297',
};

export function errorBody(code: string, message: string): { error: object } {
  return { error: { code, message } };
}

const defaultRoutes: Record<string, MockApiRoute> = {
  '/api/health': { body: connectedHealth },
  '/api/services': { body: { services: [] } },
};

function parseRequestBody(init: RequestInit | undefined): unknown {
  return typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
}

/**
 * Replaces fetch with a stub that answers by request path. A key can be a path, which
 * matches every method, or "METHOD path" (for example "POST /api/sqs/queues"), which wins
 * over the bare path. Pass a function as a route to inspect the request or to change the
 * answer between calls.
 */
export function mockApi(routes: Record<string, MockApiRoute>): Mock {
  const allRoutes = { ...defaultRoutes, ...routes };
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const method = init?.method ?? 'GET';
    const route = allRoutes[`${method} ${path}`] ?? allRoutes[path];
    if (!route) {
      const body = errorBody('NOT_MOCKED', `No mock for ${method} ${path}`);
      return new Response(JSON.stringify(body), { status: HTTP_NOT_FOUND });
    }
    const response =
      typeof route === 'function'
        ? await route({ method, path, body: parseRequestBody(init) })
        : route;
    const status = response.status ?? HTTP_OK;
    return status === HTTP_NO_CONTENT
      ? new Response(null, { status })
      : new Response(JSON.stringify(response.body), { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const LATE_ANSWER_MS = 50;

/**
 * A route that answers after the others. A list that answers first drops a deleted row while its
 * dialog still waits for the rest, so use it to check that the success message survives that.
 */
export function lateRoute(response: MockApiResponse): MockApiRoute {
  return () =>
    new Promise((resolve) => {
      setTimeout(() => resolve(response), LATE_ANSWER_MS);
    });
}

const HTTP_CONFLICT = 409;

/**
 * The save route of a setting that changes elsewhere while its form is open: the API refuses the
 * first save, and takes the second one with `answer`. `changeElsewhere` makes that change, so that
 * the GET route of the test answers the new state from then on.
 */
export function refuseOnceAsChanged(
  changeElsewhere: () => void,
  answer: MockApiResponse,
): MockApiRoute {
  let isRefused = false;
  return () => {
    if (isRefused) return answer;
    isRefused = true;
    changeElsewhere();
    return {
      status: HTTP_CONFLICT,
      body: errorBody('ChangedSinceOpened', 'The setting changed since you opened this page.'),
    };
  };
}

/** Returns the parsed JSON bodies of the requests the stub received for a method and path. */
export function getRequestBodies(fetchMock: Mock, method: string, path: string): unknown[] {
  return fetchMock.mock.calls
    .filter(
      ([input, init]) =>
        String(input) === path && ((init as RequestInit | undefined)?.method ?? 'GET') === method,
    )
    .map(([, init]) => parseRequestBody(init as RequestInit | undefined));
}

export function renderApp(initialPath: string): RenderResult {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <App />
    </MemoryRouter>,
  );
}

/** The dialog stays open with the error, and no flash message behind it repeats the text. */
export async function expectErrorInDialog(
  dialogName: string,
  { header, message }: { header: string; message: string },
): Promise<void> {
  const alert = await within(screen.getByRole('dialog', { name: dialogName })).findByRole('alert');
  expect(alert).toHaveTextContent(header);
  expect(alert).toHaveTextContent(message);
  expect(screen.getAllByText(message)).toHaveLength(1);
}
