import { Hono } from 'hono';
import { createBucketsRoutes } from './buckets/routes.js';
import { createNotificationsRoutes } from './notifications/routes.js';
import { createObjectActionsRoutes } from './object-actions/routes.js';
import { createObjectsRoutes } from './objects/routes.js';
import { createPermissionsRoutes } from './permissions/routes.js';
import { createPropertiesRoutes } from './properties/routes.js';
import type { S3AreaRoutes, S3Context } from './s3-context.js';

/**
 * Each area owns one folder and defines its full paths under /buckets, so they are all mounted
 * at the module root.
 */
const AREA_ROUTES: readonly S3AreaRoutes[] = [
  createBucketsRoutes,
  createObjectsRoutes,
  createObjectActionsRoutes,
  createPropertiesRoutes,
  createPermissionsRoutes,
  createNotificationsRoutes,
];

export function createS3Routes(context: S3Context): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
