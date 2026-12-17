import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { functionNameSchema, qualifierQuerySchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { functionSettingsSchema, roleArnSchema, runtimeSchema } from './function-settings.js';
import {
  createFunction,
  deleteFunction,
  getFunction,
  listFunctions,
  updateConfiguration,
} from './functions-service.js';

const createFunctionSchema = z.object({
  functionName: functionNameSchema,
  runtime: runtimeSchema,
  architecture: z.enum(['x86_64', 'arm64']).default('x86_64'),
  executionRole: z.discriminatedUnion('type', [
    z.object({ type: z.literal('create') }),
    z.object({ type: z.literal('existing'), roleArn: roleArnSchema }),
  ]),
});

/** Functions: list, create, read, delete and configuration (/functions). */
export function createFunctionsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions', async (c) => c.json({ functions: await listFunctions(context) }));

  routes.post('/functions', validate('json', createFunctionSchema), async (c) =>
    c.json({ function: await createFunction(context, c.req.valid('json')) }, 201),
  );

  routes.get('/functions/:name', validate('query', qualifierQuerySchema), async (c) => {
    const { qualifier } = c.req.valid('query');
    return c.json({ function: await getFunction(context, c.req.param('name'), qualifier) });
  });

  routes.delete('/functions/:name', async (c) => {
    await deleteFunction(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.patch(
    '/functions/:name/configuration',
    validate('json', functionSettingsSchema),
    async (c) =>
      c.json({
        function: await updateConfiguration(context, c.req.param('name'), c.req.valid('json')),
      }),
  );

  return routes;
}
