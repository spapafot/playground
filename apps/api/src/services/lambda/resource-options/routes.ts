import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  listResourceOptions,
  listS3Buckets,
  RESOURCE_OPTION_TYPES,
} from './resource-options-service.js';

const typeParamSchema = z.object({ type: z.enum(RESOURCE_OPTION_TYPES) });

/** Resources of other services for the pickers of the Lambda forms (/resource-options/:type). */
export function createResourceOptionsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/resource-options/:type', validate('param', typeParamSchema), async (c) =>
    c.json({ options: await listResourceOptions(context, c.req.valid('param').type) }),
  );

  routes.get('/s3-buckets', async (c) => c.json({ buckets: await listS3Buckets(context) }));

  return routes;
}
