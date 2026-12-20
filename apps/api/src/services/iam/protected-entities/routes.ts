import { Hono } from 'hono';
import type { IamContext } from '../iam-context.js';
import { createProtectedEntities } from './protected-entities-service.js';

export function createProtectedEntitiesRoutes(context: IamContext): Hono {
  const routes = new Hono();
  const guard = createProtectedEntities(context);
  routes.get('/protected-entities', async (c) =>
    c.json({ protectedEntities: await guard.getProtectedEntities() }),
  );
  return routes;
}
