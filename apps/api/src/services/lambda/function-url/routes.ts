import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { LambdaContext } from '../lambda-context.js';
import { functionUrlSchema, functionUrlUpdateSchema } from './function-url-schema.js';
import {
  createFunctionUrlConfig,
  deleteFunctionUrlConfig,
  getFunctionUrlConfig,
  updateFunctionUrlConfig,
} from './function-url-service.js';

/** The function URL (/functions/:name/url). */
export function createFunctionUrlRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/url', async (c) =>
    c.json({ functionUrl: await getFunctionUrlConfig(context, c.req.param('name')) }),
  );

  routes.put('/functions/:name/url', validate('json', functionUrlSchema), async (c) =>
    c.json({
      functionUrl: await createFunctionUrlConfig(context, c.req.param('name'), c.req.valid('json')),
    }),
  );

  routes.patch('/functions/:name/url', validate('json', functionUrlUpdateSchema), async (c) =>
    c.json({
      functionUrl: await updateFunctionUrlConfig(context, c.req.param('name'), c.req.valid('json')),
    }),
  );

  routes.delete('/functions/:name/url', async (c) => {
    await deleteFunctionUrlConfig(context, c.req.param('name'));
    return c.body(null, 204);
  });

  return routes;
}
