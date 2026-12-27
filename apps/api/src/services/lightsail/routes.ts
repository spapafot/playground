import { Hono } from 'hono';
import { createAutoSnapshotsRoutes } from './auto-snapshots/routes.js';
import { createCatalogRoutes } from './catalog/routes.js';
import { createContainersRoutes } from './containers/routes.js';
import { createDatabasesRoutes } from './databases/routes.js';
import { createDomainsRoutes } from './domains/routes.js';
import { createInstancesRoutes } from './instances/routes.js';
import type { LightsailAreaRoutes, LightsailContext } from './lightsail-context.js';
import { createMonitoringRoutes } from './monitoring/routes.js';
import { createNetworkingRoutes } from './networking/routes.js';
import { createSnapshotsRoutes } from './snapshots/routes.js';
import { createStorageRoutes } from './storage/routes.js';
import { createTagsRoutes } from './tags/routes.js';
import { createWebAddressesRoutes } from './web-addresses/routes.js';

/**
 * Each area owns one folder and defines its full paths (/instances, /disks, /buckets ...), so
 * they are all mounted at the module root. Within an area, static segments come before :name.
 */
const AREA_ROUTES: readonly LightsailAreaRoutes[] = [
  createCatalogRoutes,
  createTagsRoutes,
  createInstancesRoutes,
  createAutoSnapshotsRoutes,
  createDatabasesRoutes,
  createContainersRoutes,
  createStorageRoutes,
  createNetworkingRoutes,
  createDomainsRoutes,
  createWebAddressesRoutes,
  createSnapshotsRoutes,
  createMonitoringRoutes,
];

export function createLightsailRoutes(context: LightsailContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
