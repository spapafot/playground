import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { policyBodySchema, tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { createServiceRoleRoutes } from '../shared/service-roles.js';
import { getGrantsResourceTags, setGrantsResourceTags } from './grant-tags.js';
import {
  createAccessGrantsInstance,
  deleteAccessGrantsInstance,
  deleteInstancePolicy,
  getAccessGrantsInstance,
  putInstancePolicy,
  setInstanceTags,
} from './access-grants-service.js';
import {
  createGrant,
  deleteGrant,
  deregisterLocation,
  GRANT_PERMISSIONS,
  GRANTEE_TYPES,
  listGrants,
  listLocations,
  registerLocation,
  setLocationRole,
} from './grants-service.js';

const roleArnSchema = z.string().min(1);

const registerLocationSchema = z.object({
  scope: z.string().startsWith('s3://'),
  roleArn: roleArnSchema,
});

const createGrantSchema = z.object({
  locationId: z.string().min(1),
  subprefix: z.string().min(1).optional(),
  isObject: z.boolean().optional(),
  permission: z.enum(GRANT_PERMISSIONS),
  granteeType: z.enum(GRANTEE_TYPES),
  granteeId: z.string().min(1),
});

const createInstanceRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/instance', async (c) => c.json({ instance: await getAccessGrantsInstance(context) }))
    .post('/instance', validate('json', z.object({ tags: tagMapSchema.optional() })), async (c) =>
      c.json(
        { instance: await createAccessGrantsInstance(context, c.req.valid('json').tags) },
        201,
      ),
    )
    .delete('/instance', async (c) => {
      await deleteAccessGrantsInstance(context);
      return c.body(null, 204);
    })
    .put('/instance/policy', validate('json', policyBodySchema), async (c) => {
      const { policy, loaded } = c.req.valid('json');
      await putInstancePolicy(context, policy, loaded);
      return c.body(null, 204);
    })
    .delete('/instance/policy', async (c) => {
      await deleteInstancePolicy(context);
      return c.body(null, 204);
    })
    .put('/instance/tags', validate('json', tagsBodySchema), async (c) => {
      await setInstanceTags(context, c.req.valid('json').tags);
      return c.body(null, 204);
    });

/** The tags of one location or one grant. */
const RESOURCE_TAGS_PATH = '/:kind{locations|grants}/:id/tags';
const resourceParamsSchema = z.object({
  kind: z.enum(['locations', 'grants']),
  id: z.string().min(1),
});

const createLocationRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/locations', async (c) => c.json({ locations: await listLocations(context) }))
    .post('/locations', validate('json', registerLocationSchema), async (c) =>
      c.json({ location: await registerLocation(context, c.req.valid('json')) }, 201),
    )
    .put('/locations/:id', validate('json', z.object({ roleArn: roleArnSchema })), async (c) => {
      await setLocationRole(context, c.req.param('id'), c.req.valid('json').roleArn);
      return c.body(null, 204);
    })
    .delete('/locations/:id', async (c) => {
      await deregisterLocation(context, c.req.param('id'));
      return c.body(null, 204);
    });

const createGrantRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/grants', async (c) => c.json({ grants: await listGrants(context) }))
    .post('/grants', validate('json', createGrantSchema), async (c) =>
      c.json({ grant: await createGrant(context, c.req.valid('json')) }, 201),
    )
    .get(RESOURCE_TAGS_PATH, validate('param', resourceParamsSchema), async (c) => {
      const { kind, id } = c.req.valid('param');
      return c.json({ tags: await getGrantsResourceTags(context, kind, id) });
    })
    .put(
      RESOURCE_TAGS_PATH,
      validate('param', resourceParamsSchema),
      validate('json', tagsBodySchema),
      async (c) => {
        const { kind, id } = c.req.valid('param');
        await setGrantsResourceTags(context, kind, id, c.req.valid('json').tags);
        return c.body(null, 204);
      },
    )
    .delete('/grants/:id', async (c) => {
      await deleteGrant(context, c.req.param('id'));
      return c.body(null, 204);
    });

export const createAccessGrantsRoutes: S3AreaRoutes = (context) =>
  new Hono().route(
    '/access-grants',
    new Hono()
      .route('/', createInstanceRoutes(context))
      .route('/', createLocationRoutes(context))
      .route('/', createGrantRoutes(context))
      .route(
        '/',
        createServiceRoleRoutes(context, {
          servicePrincipals: ['access-grants.s3.amazonaws.com'],
          // S3 Access Grants records the grantee as the source identity of the session
          extraTrustActions: ['sts:SetSourceIdentity'],
          purpose: 'Amazon S3 Access Grants',
        }),
      ),
  );
