import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import {
  BEDROCK_SERVICE_PRINCIPAL,
  createServiceRole,
  getModelOptions,
  listS3Buckets,
  listServiceRoles,
} from './shared-service.js';

const createServiceRoleSchema = z.object({
  // IAM's own rule for role names
  roleName: z.string().regex(/^[\w+=,.@-]{1,64}$/),
  servicePrincipal: z
    .string()
    .regex(/^[a-z0-9.-]+\.amazonaws\.com$/)
    .default(BEDROCK_SERVICE_PRINCIPAL),
});

/** What several areas' forms share: the model picker, the role picker and the S3 picker. */
export const createSharedRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/model-options', async (c) => c.json(await getModelOptions(context)));

  routes.get('/service-roles', async (c) => c.json({ roles: await listServiceRoles(context) }));

  routes.post('/service-roles', validate('json', createServiceRoleSchema), async (c) => {
    const role = await createServiceRole(context, c.req.valid('json'));
    return c.json({ role }, 201);
  });

  routes.get('/s3-buckets', async (c) => c.json({ buckets: await listS3Buckets(context) }));

  return routes;
};
