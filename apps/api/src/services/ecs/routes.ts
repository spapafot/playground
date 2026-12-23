import { Hono } from 'hono';
import { createAccountSettingsRoutes } from './account-settings/routes.js';
import { createAutoScalingRoutes } from './auto-scaling/routes.js';
import { createCloudMapRoutes } from './cloud-map/routes.js';
import { createClustersRoutes } from './clusters/routes.js';
import type { EcsAreaRoutes, EcsContext } from './ecs-context.js';
import { createEventHistoryRoutes } from './event-history/routes.js';
import { createWorkloadLogsRoutes } from './logs/routes.js';
import { createEcsMetricsRoutes } from './metrics/routes.js';
import { createScheduledTasksRoutes } from './scheduled-tasks/routes.js';
import { createServiceDiscoveryRoutes } from './service-discovery/routes.js';
import { createServicesRoutes } from './services/routes.js';
import { createTaskDefinitionsRoutes } from './task-definitions/routes.js';
import { createTasksRoutes } from './tasks/routes.js';

/**
 * Each area owns one folder and defines its full paths (/clusters, /clusters/:cluster/services,
 * /task-definitions ...), so they are all mounted at the module root. Services and tasks come
 * before clusters, whose /clusters/:cluster routes would otherwise be tried first.
 */
const AREA_ROUTES: readonly EcsAreaRoutes[] = [
  createServicesRoutes,
  createTasksRoutes,
  createWorkloadLogsRoutes,
  createEcsMetricsRoutes,
  createAutoScalingRoutes,
  createScheduledTasksRoutes,
  createEventHistoryRoutes,
  createCloudMapRoutes,
  createServiceDiscoveryRoutes,
  createClustersRoutes,
  createTaskDefinitionsRoutes,
  createAccountSettingsRoutes,
];

export function createEcsRoutes(context: EcsContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
