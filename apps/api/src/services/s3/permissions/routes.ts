import { Hono } from 'hono';
import type { S3Context } from '../s3-context.js';
import { getBucketPermissions } from './permissions-service.js';

/** The bucket page's Permissions tab (/buckets/:bucket/permissions). */
export function createPermissionsRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/permissions', async (c) =>
    c.json(await getBucketPermissions(context, c.req.param('bucket'))),
  );

  return routes;
}
