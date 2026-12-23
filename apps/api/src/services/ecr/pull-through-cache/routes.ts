import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { REGISTRY_PREFIX_PATTERN, ROOT_PREFIX } from '../registry-prefix.js';
import type { CacheRulesService } from './cache-rules-service.js';

const MIN_PREFIX_LENGTH = 2;
const MAX_PREFIX_LENGTH = 30;
const CREDENTIAL_ARN_PATTERN =
  /^arn:aws(?:-\w+)*:secretsmanager:[a-zA-Z0-9-:]+:secret:ecr-pullthroughcache\/[a-zA-Z0-9/_+=.@-]+$/;
const UPSTREAM_URL_PATTERN = /^[a-z0-9]+(?:[.-][a-z0-9]+)+$/;

const prefixSchema = z
  .string()
  .min(MIN_PREFIX_LENGTH)
  .max(MAX_PREFIX_LENGTH)
  .regex(REGISTRY_PREFIX_PATTERN, 'Use lowercase letters, numbers, and ._-/ between them');

const credentialArnSchema = z
  .string()
  .regex(CREDENTIAL_ARN_PATTERN, 'The name of the secret must start with ecr-pullthroughcache/');

const createSchema = z.object({
  cachePrefix: prefixSchema,
  upstreamUrl: z.string().regex(UPSTREAM_URL_PATTERN, 'Expected a host name without https://'),
  upstreamPrefix: prefixSchema.default(ROOT_PREFIX),
  credentialArn: credentialArnSchema.optional(),
});

const updateSchema = z.object({ credentialArn: credentialArnSchema });

export function createCacheRulesRoutes(service: CacheRulesService) {
  return new Hono()
    .get('/registry/cache-rules', async (context) =>
      context.json({ cacheRules: await service.listCacheRules() }),
    )
    .post('/registry/cache-rules', validate('json', createSchema), async (context) =>
      context.json({ cacheRule: await service.createCacheRule(context.req.valid('json')) }, 201),
    )
    .patch('/registry/cache-rules/:prefix', validate('json', updateSchema), async (context) => {
      await service.updateCredentials(
        context.req.param('prefix'),
        context.req.valid('json').credentialArn,
      );
      return context.body(null, 204);
    })
    .post('/registry/cache-rules/:prefix/validate', async (context) =>
      context.json({ validation: await service.validateCacheRule(context.req.param('prefix')) }),
    )
    .delete('/registry/cache-rules/:prefix', async (context) => {
      await service.deleteCacheRule(context.req.param('prefix'));
      return context.body(null, 204);
    });
}
