import { Hono } from 'hono';
import type { LightsailContext } from '../lightsail-context.js';
import { createBucketsRoutes } from './buckets-routes.js';
import { createDisksRoutes } from './disks-routes.js';

/** Buckets and disks. */
export function createStorageRoutes(context: LightsailContext): Hono {
  const routes = new Hono();
  routes.route('/', createBucketsRoutes(context));
  routes.route('/', createDisksRoutes(context));
  return routes;
}
