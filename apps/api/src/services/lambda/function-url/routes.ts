import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  deleteFunctionUrlConfig,
  getFunctionUrlConfig,
  putFunctionUrlConfig,
} from './function-url-service.js';

const functionUrlSchema = z.object({
  authType: z.enum(['NONE', 'AWS_IAM']),
  invokeMode: z.enum(['BUFFERED', 'RESPONSE_STREAM']).optional(),
});

/** The function URL (/functions/:name/url). */
export function createFunctionUrlRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/url', async (c) =>
    c.json({ functionUrl: await getFunctionUrlConfig(context, c.req.param('name')) }),
  );

  routes.put('/functions/:name/url', validate('json', functionUrlSchema), async (c) =>
    c.json({
      functionUrl: await putFunctionUrlConfig(context, c.req.param('name'), c.req.valid('json')),
    }),
  );

  routes.delete('/functions/:name/url', async (c) => {
    await deleteFunctionUrlConfig(context, c.req.param('name'));
    return c.body(null, 204);
  });

  return routes;
}
