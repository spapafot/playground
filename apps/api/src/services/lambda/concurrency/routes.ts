import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  deleteProvisionedConcurrency,
  getConcurrency,
  putProvisionedConcurrency,
  setRecursiveLoop,
  setReservedConcurrency,
} from './concurrency-service.js';

const reservedConcurrencySchema = z.object({ reserved: z.number().int().min(0).nullable() });
const recursiveLoopSchema = z.object({ recursiveLoop: z.enum(['Allow', 'Terminate']) });
const provisionedConcurrencySchema = z.object({ concurrentExecutions: z.number().int().min(1) });

/** Reserved and provisioned concurrency and recursive loop detection of a function. */
export function createConcurrencyRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/concurrency', async (c) =>
    c.json({ concurrency: await getConcurrency(context, c.req.param('name')) }),
  );

  routes.put(
    '/functions/:name/concurrency',
    validate('json', reservedConcurrencySchema),
    async (c) => {
      await setReservedConcurrency(context, c.req.param('name'), c.req.valid('json').reserved);
      return c.body(null, 204);
    },
  );

  routes.put(
    '/functions/:name/recursive-loop',
    validate('json', recursiveLoopSchema),
    async (c) => {
      await setRecursiveLoop(context, c.req.param('name'), c.req.valid('json').recursiveLoop);
      return c.body(null, 204);
    },
  );

  routes.put(
    '/functions/:name/provisioned-concurrency/:qualifier',
    validate('json', provisionedConcurrencySchema),
    async (c) => {
      const { name, qualifier } = c.req.param();
      const { concurrentExecutions } = c.req.valid('json');
      await putProvisionedConcurrency(context, name, qualifier, concurrentExecutions);
      return c.body(null, 204);
    },
  );

  routes.delete('/functions/:name/provisioned-concurrency/:qualifier', async (c) => {
    await deleteProvisionedConcurrency(context, c.req.param('name'), c.req.param('qualifier'));
    return c.body(null, 204);
  });

  return routes;
}
