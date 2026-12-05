import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createServiceRole,
  listContainerImages,
  listS3Buckets,
  listServiceRoles,
} from './shared-service.js';

const createServiceRoleSchema = z.object({
  // IAM's own rule for role names
  roleName: z.string().regex(/^[\w+=,.@-]{1,64}$/),
});

/** What several areas' forms share: the role picker, the S3 picker and the image picker. */
export const createSharedRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/service-roles', async (c) => c.json({ roles: await listServiceRoles(context) }));

  routes.post('/service-roles', validate('json', createServiceRoleSchema), async (c) => {
    const role = await createServiceRole(context, c.req.valid('json').roleName);
    return c.json({ role }, 201);
  });

  routes.get('/s3-buckets', async (c) => c.json({ buckets: await listS3Buckets(context) }));

  routes.get('/container-images', async (c) =>
    c.json({ images: await listContainerImages(context) }),
  );

  return routes;
};
