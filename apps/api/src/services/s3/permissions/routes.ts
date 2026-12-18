import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { S3Context } from '../s3-context.js';
import {
  bucketAclSchema,
  bucketCorsSchema,
  bucketPolicySchema,
  ownershipBodySchema,
  publicAccessBlockSchema,
} from './permissions-schemas.js';
import {
  deleteBucketPolicy,
  getBucketPermissions,
  setBucketAcl,
  setBucketCors,
  setBucketPolicy,
  setObjectOwnership,
  setPublicAccessBlock,
} from './permissions-service.js';

/** The bucket page's Permissions tab (/buckets/:bucket/permissions and one route per setting). */
export function createPermissionsRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/permissions', async (c) =>
    c.json(await getBucketPermissions(context, c.req.param('bucket'))),
  );

  routes.put(
    '/buckets/:bucket/public-access-block',
    validate('json', publicAccessBlockSchema),
    async (c) => {
      await setPublicAccessBlock(context, c.req.param('bucket'), c.req.valid('json'));
      return c.body(null, 204);
    },
  );

  routes.put('/buckets/:bucket/policy', validate('json', bucketPolicySchema), async (c) => {
    await setBucketPolicy(context, c.req.param('bucket'), c.req.valid('json').policy);
    return c.body(null, 204);
  });

  routes.delete('/buckets/:bucket/policy', async (c) => {
    await deleteBucketPolicy(context, c.req.param('bucket'));
    return c.body(null, 204);
  });

  routes.put('/buckets/:bucket/ownership', validate('json', ownershipBodySchema), async (c) => {
    await setObjectOwnership(context, c.req.param('bucket'), c.req.valid('json').ownership);
    return c.body(null, 204);
  });

  routes.put('/buckets/:bucket/acl', validate('json', bucketAclSchema), async (c) => {
    await setBucketAcl(context, c.req.param('bucket'), c.req.valid('json').grants);
    return c.body(null, 204);
  });

  routes.put('/buckets/:bucket/cors', validate('json', bucketCorsSchema), async (c) => {
    // S3 validates the methods itself, with a message that names the wrong one
    await setBucketCors(context, c.req.param('bucket'), c.req.valid('json').rules);
    return c.body(null, 204);
  });

  return routes;
}
