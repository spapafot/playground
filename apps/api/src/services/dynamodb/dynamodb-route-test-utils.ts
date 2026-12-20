import { Hono } from 'hono';
import { toApiError } from '../../emulator/errors.js';

/** Mounts area routes with the same error mapping as the real app, so statuses reach the test. */
export function createRouteTestApp(routes: Hono): Hono {
  const app = new Hono().route('/', routes);
  app.onError((error, context) => {
    const apiError = toApiError(error);
    return context.json(
      { error: { code: apiError.code, message: apiError.message } },
      apiError.status,
    );
  });
  return app;
}

export function sendJson(app: Hono, method: string, path: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
