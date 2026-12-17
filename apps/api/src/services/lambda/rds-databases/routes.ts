import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LambdaContext } from '../lambda-context.js';
import { listDatabases } from './database-targets.js';
import { connectDatabase, listConnectedDatabases } from './rds-databases-service.js';

const connectSchema = z.object({
  kind: z.enum(['instance', 'cluster']),
  identifier: z.string().min(1),
});

/** RDS databases a function is connected to, and the ones it can connect to. */
export function createRdsDatabasesRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/rds-databases', async (c) => c.json({ databases: await listDatabases(context) }));

  routes.get('/functions/:name/rds-databases', async (c) =>
    c.json({ databases: await listConnectedDatabases(context, c.req.param('name')) }),
  );

  routes.post('/functions/:name/rds-databases', validate('json', connectSchema), async (c) => {
    const { kind, identifier } = c.req.valid('json');
    const database = await connectDatabase(context, c.req.param('name'), kind, identifier);
    return c.json({ database }, 201);
  });

  return routes;
}
