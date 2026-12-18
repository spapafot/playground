import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { isJson, qualifierSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { invokeFunction } from './invocations-service.js';

const MAX_PAYLOAD_BYTES = 6 * 1024 * 1024;

const TENANT_ID_PATTERN = /^[a-zA-Z0-9._:/=+@ -]{1,256}$/;

const invokeSchema = z.object({
  payload: z.string().max(MAX_PAYLOAD_BYTES).refine(isJson, 'The event must be valid JSON'),
  invocationType: z.enum(['RequestResponse', 'Event']).default('RequestResponse'),
  qualifier: qualifierSchema,
  tenantId: z.string().regex(TENANT_ID_PATTERN).optional(),
});

/** Test invocations of a function (/functions/:name/invoke). */
export function createInvocationsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.post('/functions/:name/invoke', validate('json', invokeSchema), async (c) =>
    c.json({ result: await invokeFunction(context, c.req.param('name'), c.req.valid('json')) }),
  );

  return routes;
}
