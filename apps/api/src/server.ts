import path from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { createApp } from './app.js';
import type { AppConfig } from './config.js';
import { parseSiteHost } from './hosted-sites.js';

const INDEX_FILE_NAME = 'index.html';
const NOT_FOUND_STATUS = 404;

export interface ServerOptions {
  /** The built web app (`apps/web/dist`, or `web/` in the package). */
  webDirectory: string;
}

/** Serves the API and the built web app from one port, for the packaged console. */
export function createServer(config: AppConfig, options: ServerOptions) {
  const api = createApp(config);
  const root = path.resolve(options.webDirectory);
  const server = new Hono();

  // An Amplify site host is the site on every path, /api and index.html included
  server.use('*', async (context, next) => {
    if (!parseSiteHost(context.req.header('host'))) {
      await next();
      return;
    }
    return api.fetch(context.req.raw, context.env);
  });

  // The API keeps its own guard, error handler and JSON 404. The trailing slash keeps page
  // routes such as /apigateway/apis out of it.
  server.all('/api/*', (context) => api.fetch(context.req.raw, context.env));

  // index.html is the only page. A cached copy would keep pointing at the bundles of an older
  // version, while the bundles themselves have hashed names.
  server.use('*', async (context, next) => {
    await next();
    if (context.res.headers.get('content-type')?.startsWith('text/html')) {
      context.header('Cache-Control', 'no-cache');
    }
  });

  server.use('*', serveStatic({ root }));

  // Client-side routes have no file. Browser navigations ask for HTML; a missing script or image
  // stays a 404. Route paths can contain dots (/s3/buckets/my.bucket), so the extension can't
  // tell them apart.
  server.get(
    '*',
    async (context, next) => {
      if (!(context.req.header('accept') ?? '').includes('text/html')) {
        return context.body(null, NOT_FOUND_STATUS);
      }
      await next();
    },
    serveStatic({ root, path: INDEX_FILE_NAME }),
  );

  server.notFound((context) => context.body(null, NOT_FOUND_STATUS));

  return server;
}
