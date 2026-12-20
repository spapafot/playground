import { Hono } from 'hono';
import { getPolicyActionCatalog } from './policy-actions-service.js';

/** The catalog needs no emulator call, so the routes take no IAM context. */
export function createPolicyActionsRoutes(): Hono {
  const routes = new Hono();
  routes.get('/policy-actions', async (c) => c.json({ services: await getPolicyActionCatalog() }));
  return routes;
}
