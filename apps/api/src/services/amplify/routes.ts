import { Hono } from 'hono';
import type { AmplifyAreaRoutes, AmplifyContext } from './amplify-context.js';
import { createCoreRoutes } from './core-routes.js';
import { createCreateRoutes } from './create/routes.js';
import { createDeploymentsRoutes } from './deployments/routes.js';
import { createHostingRoutes } from './hosting/routes.js';
import { createMonitoringRoutes } from './monitoring/routes.js';
import { createSettingsRoutes } from './settings/routes.js';

/**
 * Each area owns one folder and defines its full paths, mostly under /apps/:appId/, so they are
 * all mounted at the module root. The shared app and branch reads come last: an area's static
 * /apps/<segment> must answer before /apps/:appId.
 */
const AREA_ROUTES: readonly AmplifyAreaRoutes[] = [
  createCreateRoutes,
  createDeploymentsRoutes,
  createHostingRoutes,
  createMonitoringRoutes,
  createSettingsRoutes,
  createCoreRoutes,
];

export function createAmplifyRoutes(context: AmplifyContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
