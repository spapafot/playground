import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { publicAccessBlockSchema } from '../shared/public-access-block.js';
import {
  policyBodySchema,
  policyTextSchema,
  tagMapSchema,
  tagsBodySchema,
} from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import {
  accessPointScopeSchema,
  putAccessPointScope,
  saveScopeSchema,
} from './access-point-scope.js';
import {
  createAccessPoint,
  deleteAccessPoint,
  deleteAccessPointPolicy,
  getAccessPoint,
  listAccessPoints,
  putAccessPointPolicy,
  setAccessPointTags,
} from './access-points-service.js';

// S3's naming rules; names that end in "-s3alias" are reserved for aliases
const ACCESS_POINT_NAME_PATTERN = /^(?!.*-s3alias$)[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;

const createAccessPointSchema = z.object({
  name: z
    .string()
    .regex(ACCESS_POINT_NAME_PATTERN, 'Use 3 to 50 lowercase letters, numbers and hyphens'),
  bucket: z.string().min(1),
  vpcId: z
    .string()
    .regex(/^vpc-[a-z0-9]+$/, 'Enter a VPC ID, for example vpc-1234567890abcdef0')
    .optional(),
  publicAccessBlock: publicAccessBlockSchema,
  policy: policyTextSchema.optional(),
  tags: tagMapSchema.optional(),
  scope: accessPointScopeSchema.optional(),
});

const listAccessPointsSchema = z.object({ bucket: z.string().min(1).optional() });

export const createAccessPointsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/access-points', validate('query', listAccessPointsSchema), async (c) => {
      const accessPoints = await listAccessPoints(context, c.req.valid('query').bucket);
      return c.json({ accessPoints });
    })
    .post('/access-points', validate('json', createAccessPointSchema), async (c) => {
      const accessPoint = await createAccessPoint(context, c.req.valid('json'));
      return c.json({ accessPoint }, 201);
    })
    .get('/access-points/:name', async (c) =>
      c.json({ accessPoint: await getAccessPoint(context, c.req.param('name')) }),
    )
    .delete('/access-points/:name', async (c) => {
      await deleteAccessPoint(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .put('/access-points/:name/policy', validate('json', policyBodySchema), async (c) => {
      const { policy, loaded } = c.req.valid('json');
      await putAccessPointPolicy(context, c.req.param('name'), policy, loaded);
      return c.body(null, 204);
    })
    .delete('/access-points/:name/policy', async (c) => {
      await deleteAccessPointPolicy(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .put('/access-points/:name/scope', validate('json', saveScopeSchema), async (c) => {
      const { loaded, ...scope } = c.req.valid('json');
      await putAccessPointScope(context, c.req.param('name'), scope, loaded);
      return c.body(null, 204);
    })
    .put('/access-points/:name/tags', validate('json', tagsBodySchema), async (c) => {
      await setAccessPointTags(context, c.req.param('name'), c.req.valid('json').tags);
      return c.body(null, 204);
    });
