import { Hono } from 'hono';
import type { EcsContext } from '../ecs-context.js';
import { getDiscoveryService, listDiscoveryServices } from './service-discovery-service.js';

/** The Cloud Map services that ECS services register their tasks in. */
export function createServiceDiscoveryRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get('/discovery-services', async (c) =>
    c.json({ discoveryServices: await listDiscoveryServices(context) }),
  );

  routes.get('/discovery-services/:id', async (c) =>
    c.json({ discoveryService: await getDiscoveryService(context, c.req.param('id')) }),
  );

  return routes;
}
