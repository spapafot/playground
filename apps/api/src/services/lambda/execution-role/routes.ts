import { Hono } from 'hono';
import type { LambdaContext } from '../lambda-context.js';
import { getExecutionRole } from './role-document-service.js';

/** The execution role's policies (/functions/:name/execution-role). */
export function createExecutionRoleRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/execution-role', async (c) =>
    c.json({ executionRole: await getExecutionRole(context, c.req.param('name')) }),
  );

  return routes;
}
