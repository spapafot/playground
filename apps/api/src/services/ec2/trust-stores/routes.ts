import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  loadBalancerNameSchema,
  tagsBodySchema,
  tagsSchema,
} from '../load-balancers/load-balancing-schemas.js';
import { createTrustStoresService } from './trust-stores-service.js';

// S3 limits: bucket names of 3-63 characters, keys of 1024 bytes
const MAX_S3_URI_LENGTH = 1100;
const MAX_OBJECT_VERSION_LENGTH = 1024;
// The Elastic Load Balancing quota per trust store
const MAX_REVOCATION_LISTS = 30;
const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/.+$/;

const nameParam = z.object({ name: loadBalancerNameSchema });
const revocationParam = nameParam.extend({ revocationId: z.coerce.number().int().positive() });

const pemObjectSchema = z.object({
  s3Uri: z
    .string()
    .max(MAX_S3_URI_LENGTH)
    .regex(S3_URI_PATTERN, 'Expected an S3 URI such as s3://bucket/prefix/object'),
  objectVersion: z.string().max(MAX_OBJECT_VERSION_LENGTH).optional(),
});

const createTrustStoreSchema = pemObjectSchema.extend({
  name: loadBalancerNameSchema,
  revocations: z.array(pemObjectSchema).max(MAX_REVOCATION_LISTS).default([]),
  tags: tagsSchema.default([]),
});

/** Trust stores for mutual TLS, created from a CA bundle in S3 and addressed by name. */
export function createTrustStoresRoutes(clients: Ec2Context) {
  const service = createTrustStoresService(clients);
  return new Hono()
    .get('/', async (context) => context.json({ trustStores: await service.listTrustStores() }))
    .post('/', validate('json', createTrustStoreSchema), async (context) =>
      context.json({ trustStore: await service.createTrustStore(context.req.valid('json')) }, 201),
    )
    .get('/:name', validate('param', nameParam), async (context) =>
      context.json({ trustStore: await service.getTrustStore(context.req.valid('param').name) }),
    )
    .delete('/:name', validate('param', nameParam), async (context) => {
      await service.deleteTrustStore(context.req.valid('param').name);
      return context.body(null, 204);
    })
    .get('/:name/ca-bundle', validate('param', nameParam), async (context) =>
      context.json({ caBundle: await service.getCaBundle(context.req.valid('param').name) }),
    )
    .put(
      '/:name/ca-bundle',
      validate('param', nameParam),
      validate('json', pemObjectSchema),
      async (context) => {
        await service.updateCaBundle(context.req.valid('param').name, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .get('/:name/revocations', validate('param', nameParam), async (context) =>
      context.json({
        revocations: await service.listRevocations(context.req.valid('param').name),
      }),
    )
    .post(
      '/:name/revocations',
      validate('param', nameParam),
      validate('json', pemObjectSchema),
      async (context) => {
        const { name } = context.req.valid('param');
        const revocation = await service.addRevocation(name, context.req.valid('json'));
        return context.json({ revocation }, 201);
      },
    )
    .get(
      '/:name/revocations/:revocationId/content',
      validate('param', revocationParam),
      async (context) => {
        const { name, revocationId } = context.req.valid('param');
        return context.json({
          revocationList: await service.getRevocationContent(name, revocationId),
        });
      },
    )
    .delete(
      '/:name/revocations/:revocationId',
      validate('param', revocationParam),
      async (context) => {
        const { name, revocationId } = context.req.valid('param');
        await service.removeRevocation(name, revocationId);
        return context.body(null, 204);
      },
    )
    .get('/:name/associations', validate('param', nameParam), async (context) =>
      context.json({
        associations: await service.listAssociations(context.req.valid('param').name),
      }),
    )
    .get('/:name/tags', validate('param', nameParam), async (context) =>
      context.json({ tags: await service.getTags(context.req.valid('param').name) }),
    )
    .put(
      '/:name/tags',
      validate('param', nameParam),
      validate('json', tagsBodySchema),
      async (context) => {
        await service.setTags(context.req.valid('param').name, context.req.valid('json').tags);
        return context.body(null, 204);
      },
    );
}
