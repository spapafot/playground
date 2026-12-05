import type { MiddlewareHandler } from 'hono';

const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);
const FORBIDDEN_STATUS = 403;

function isLoopbackUrl(url: string): boolean {
  try {
    return LOOPBACK_HOSTNAMES.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * The emulator refuses browser requests so that web pages cannot drive it, and this API holds
 * its credentials, so it must not become the way around that:
 * - a host name other than a loopback one means DNS rebinding (a page whose domain now
 *   resolves to 127.0.0.1 and reads the answers as same-origin);
 * - a foreign Origin means a page on another site posting to the API, which browsers send
 *   without asking. "null" comes from sandboxed frames and file pages.
 * Requests without an Origin (curl, scripts, tests) are not from a web page and pass.
 */
export function localRequestsOnly(): MiddlewareHandler {
  return async (context, next) => {
    if (!isLoopbackUrl(context.req.url)) {
      return context.json(
        {
          error: {
            code: 'NOT_LOCAL_REQUEST',
            message: 'Playground answers only requests to localhost or 127.0.0.1.',
          },
        },
        FORBIDDEN_STATUS,
      );
    }

    const origin = context.req.header('origin');
    if (origin !== undefined && !isLoopbackUrl(origin)) {
      return context.json(
        {
          error: {
            code: 'NOT_LOCAL_REQUEST',
            message: 'Playground refuses requests sent by pages on other sites.',
          },
        },
        FORBIDDEN_STATUS,
      );
    }

    await next();
  };
}
