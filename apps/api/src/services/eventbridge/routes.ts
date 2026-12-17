import { Hono } from 'hono';
import { createBusRoutes } from './buses/routes.js';
import type { EventBridgeAreaRoutes, EventBridgeContext } from './eventbridge-context.js';
import { createEventRoutes } from './events/routes.js';
import { createRuleRoutes } from './rules/routes.js';

const AREA_ROUTES: EventBridgeAreaRoutes[] = [createBusRoutes, createRuleRoutes, createEventRoutes];

/** Every area defines its full paths, so they all mount at the service root. */
export function createEventBridgeRoutes(context: EventBridgeContext) {
  const routes = new Hono();
  for (const createAreaRoutes of AREA_ROUTES) routes.route('/', createAreaRoutes(context));
  return routes;
}
