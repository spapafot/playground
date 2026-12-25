import { Hono } from 'hono';
import { createBackupsRoutes } from './backups/routes.js';
import { createConnectionsRoutes } from './connections/routes.js';
import { createCreateRoutes } from './create/routes.js';
import { createDatabasesRoutes } from './databases/routes.js';
import { createGroupsRoutes } from './groups/routes.js';
import { createOperationsRoutes } from './operations/routes.js';
import type { RdsAreaRoutes, RdsContext } from './rds-context.js';
import { createReservationsRoutes } from './reservations/routes.js';
import { createSharedRoutes } from './shared/routes.js';

/**
 * Each area owns one folder and defines its full paths, so they are all mounted at the module
 * root. An area adds only the paths listed here for it:
 * - shared: GET /db-instances, GET /db-instances/:id, GET /db-clusters, GET /db-clusters/:id,
 *   /engine-versions, /orderable-instance-classes, /tags
 * - databases: actions under /db-instances/:id/... and /db-clusters/:id/... (stop, start,
 *   reboot, promote, failover, logs, events), DELETE /db-instances/:id and /db-clusters/:id
 * - create: POST /db-instances, POST /db-clusters, PATCH /db-instances/:id and
 *   /db-clusters/:id, /db-instances/:id/valid-modifications, /db-instances/:id/read-replicas,
 *   /db-instances/:id/restore-point-in-time, /db-clusters/:id/restore-point-in-time,
 *   /db-snapshots/:id/restore, /db-cluster-snapshots/:id/restore, /create-options/... (pickers)
 * - backups: /db-snapshots and /db-cluster-snapshots (except .../restore), /export-tasks,
 *   /automated-backups, /export/...
 * - groups: /subnet-groups, /parameter-groups, /cluster-parameter-groups, /option-groups
 * - operations: /dashboard, /events, /event-subscriptions, /recommendations, /certificates
 * - connections: /query-editor/..., /proxies, /integrations, /insights/...
 * - reservations: /reserved-instances, /reserved-offerings, /capacity-reservations
 */
const AREA_ROUTES: readonly RdsAreaRoutes[] = [
  createSharedRoutes,
  createDatabasesRoutes,
  createCreateRoutes,
  createBackupsRoutes,
  createGroupsRoutes,
  createOperationsRoutes,
  createConnectionsRoutes,
  createReservationsRoutes,
];

export function createRdsRoutes(context: RdsContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
