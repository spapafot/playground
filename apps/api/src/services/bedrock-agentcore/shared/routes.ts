import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { listServiceRoles } from '../../shared/service-role.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import { takeBackPermissions } from './role-permissions.js';
import { isRoleInUse } from './role-usage.js';
import {
  createServiceRole,
  deleteServiceRole,
  listContainerImages,
  listS3Buckets,
} from './shared-service.js';
import {
  getResourceTags,
  resourceArnSchema,
  saveResourceTags,
  tagsSchema,
} from './tags-service.js';

// IAM's own rule for role names
const roleNameSchema = z.string().regex(/^[\w+=,.@-]{1,64}$/);

// The API makes the resources of a role's permissions from these. IAM would read an asterisk, a
// question mark or "${" as more than the characters of an object key.
const PERMISSION_S3_URI_PATTERN =
  /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/(?:[^*?$]|\$(?!\{))*)?$/;
const permissionS3UriSchema = z
  .string()
  .regex(
    PERMISSION_S3_URI_PATTERN,
    'A new role takes only an S3 URI without *, ? and ${, such as s3://bucket/folder/',
  );
const MAX_SKILL_URIS = 100;

const createServiceRoleSchema = z.object({
  roleName: roleNameSchema,
  // A browser's execution role: the role gets permission to write the recordings there
  recordingS3Uri: permissionS3UriSchema
    .regex(/^s3:\/\/[^/]+\/./, 'Enter an S3 URI with a prefix, such as s3://bucket/recordings/')
    .optional(),
  // A harness's role: the role gets permission to read these skills
  skillS3Uris: z.array(permissionS3UriSchema).max(MAX_SKILL_URIS).optional(),
  /** Names what this save adds to a role, for the DELETE below. */
  permissionId: z.uuid().default(() => randomUUID()),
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

  routes.get('/service-roles', async (c) =>
    c.json({ roles: await listServiceRoles(context.iam()) }),
  );

  routes.post('/service-roles', validate('json', createServiceRoleSchema), async (c) => {
    const { roleName, permissionId, ...permissions } = c.req.valid('json');
    return c.json(await createServiceRole(context, roleName, permissions, permissionId), 201);
  });

  routes.get(
    '/service-roles/:roleName/usage',
    validate('param', z.object({ roleName: roleNameSchema })),
    async (c) => c.json({ inUse: await isRoleInUse(context, c.req.valid('param').roleName) }),
  );

  routes.delete(
    '/service-roles/:roleName',
    validate('param', z.object({ roleName: roleNameSchema })),
    async (c) => {
      await deleteServiceRole(context, c.req.valid('param').roleName);
      return c.body(null, 204);
    },
  );

  routes.delete(
    '/service-roles/:roleName/permissions/:permissionId',
    validate('param', z.object({ roleName: roleNameSchema, permissionId: z.uuid() })),
    async (c) => {
      const { roleName, permissionId } = c.req.valid('param');
      await takeBackPermissions(context, roleName, permissionId);
      return c.body(null, 204);
    },
  );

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
