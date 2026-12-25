import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import { recordingS3UriSchema } from '../tools/tools-schemas.js';
import {
  createServiceRole,
  listContainerImages,
  listS3Buckets,
  listServiceRoles,
} from './shared-service.js';
import {
  getResourceTags,
  resourceArnSchema,
  saveResourceTags,
  tagsSchema,
} from './tags-service.js';

const createServiceRoleSchema = z.object({
  // IAM's own rule for role names
  roleName: z.string().regex(/^[\w+=,.@-]{1,64}$/),
  // A browser's execution role: the role gets permission to write the recordings there
  recordingS3Uri: recordingS3UriSchema.optional(),
});

const tagsQuerySchema = z.object({ arn: resourceArnSchema });

const saveTagsSchema = z.object({
  arn: resourceArnSchema,
  tags: tagsSchema,
  /** The tags that the form was opened with. */
  loaded: tagsSchema.optional(),
});

/** What several areas share: the pickers for roles, buckets and images, and the tags. */
export const createSharedRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/service-roles', async (c) => c.json({ roles: await listServiceRoles(context) }));

  routes.post('/service-roles', validate('json', createServiceRoleSchema), async (c) => {
    const { roleName, recordingS3Uri } = c.req.valid('json');
    const role = await createServiceRole(context, roleName, { recordingS3Uri });
    return c.json({ role }, 201);
  });

  routes.get('/s3-buckets', async (c) => c.json({ buckets: await listS3Buckets(context) }));

  routes.get('/container-images', async (c) =>
    c.json({ images: await listContainerImages(context) }),
  );

  routes.get('/tags', validate('query', tagsQuerySchema), async (c) =>
    c.json({ tags: await getResourceTags(context, c.req.valid('query').arn) }),
  );

  routes.put('/tags', validate('json', saveTagsSchema), async (c) => {
    const { arn, tags, loaded } = c.req.valid('json');
    await saveResourceTags(context, arn, tags, loaded);
    return c.body(null, 204);
  });

  return routes;
};
