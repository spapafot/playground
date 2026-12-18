import { Hono } from 'hono';
import { createArchiveRoutes } from './archives/routes.js';
import { createBusRoutes } from './buses/routes.js';
import type { EventBridgeAreaRoutes, EventBridgeContext } from './eventbridge-context.js';
import { createEventRoutes } from './events/routes.js';
import { createIntegrationRoutes } from './integration/routes.js';
import { createPipeRoutes } from './pipes/routes.js';
import { createRuleRoutes } from './rules/routes.js';
import { createSchemaRegistryRoutes } from './schema-registry/routes.js';
import { createSchedulerRoutes } from './scheduler/routes.js';
import { createServiceRoleRoutes } from './service-roles/routes.js';

const AREA_ROUTES: EventBridgeAreaRoutes[] = [
  createBusRoutes,
  createRuleRoutes,
  createEventRoutes,
  createArchiveRoutes,
  createIntegrationRoutes,
  createSchemaRegistryRoutes,
  createServiceRoleRoutes,
  createSchedulerRoutes,
  createPipeRoutes,
];

/** Every area defines its full paths, so they all mount at the service root. */
export function createEventBridgeRoutes(context: EventBridgeContext) {
  const routes = new Hono();
  for (const createAreaRoutes of AREA_ROUTES) routes.route('/', createAreaRoutes(context));
  return routes;
}
