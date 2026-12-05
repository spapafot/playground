import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import type { KmsService } from './kms-service.js';

// AWS's limits: an alias name of up to 256 characters including "alias/", a description of up to
// 8,192 characters, a key policy of up to 32 KB, 50 tags with keys of 128 and values of 256
const MAX_ALIAS_LENGTH = 250;
const ALIAS_PATTERN = /^[a-zA-Z0-9/_-]+$/;
const RESERVED_ALIAS_PREFIX = 'aws/';
const MAX_DESCRIPTION_LENGTH = 8192;
const MAX_POLICY_LENGTH = 32768;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const RESERVED_TAG_PREFIX = 'aws:';
const MIN_ROTATION_DAYS = 90;
const MAX_ROTATION_DAYS = 2560;
const DEFAULT_ROTATION_DAYS = 365;
// The emulator answers a waiting period outside 7-30 with a bare "UnknownError"
const MIN_DELETION_WINDOW_DAYS = 7;
const MAX_DELETION_WINDOW_DAYS = 30;

const aliasName = z
  .string()
  .min(1, 'Enter an alias.')
  .max(MAX_ALIAS_LENGTH)
  .regex(ALIAS_PATTERN, 'Use only letters, numbers, slashes (/), underscores (_) and dashes (-).')
  .refine((alias) => !alias.startsWith(RESERVED_ALIAS_PREFIX), {
    message: 'Alias names that begin with aws/ are reserved for AWS managed keys.',
  });

const tagMap = z
  .record(
    z
      .string()
      .min(1)
      .max(MAX_TAG_KEY_LENGTH)
      .refine((key) => !key.startsWith(RESERVED_TAG_PREFIX), {
        message: "Tag keys can't start with aws:.",
      }),
    z.string().max(MAX_TAG_VALUE_LENGTH),
  )
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
    message: `A key has at most ${MAX_TAGS} tags.`,
  });

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

// The emulator answers invalid JSON with a bare "UnknownError", so the API checks it first
const policyDocument = z
  .string()
  .min(1)
  .max(MAX_POLICY_LENGTH)
  .refine(isJsonObject, { message: 'The policy must be a JSON object.' });

const listQuerySchema = z.object({ manager: z.enum(['customer', 'aws']).default('customer') });

const createKeySchema = z.object({
  alias: aliasName,
  description: z.string().max(MAX_DESCRIPTION_LENGTH).default(''),
  tags: tagMap.default({}),
  policy: policyDocument,
});

const policySchema = z.object({ policy: policyDocument });
const tagsSchema = z.object({ tags: tagMap });

const rotationSchema = z.object({
  enabled: z.boolean(),
  periodInDays: z
    .number()
    .int()
    .min(MIN_ROTATION_DAYS)
    .max(MAX_ROTATION_DAYS)
    .default(DEFAULT_ROTATION_DAYS),
});

const deletionSchema = z.object({
  pendingWindowInDays: z
    .number()
    .int()
    .min(MIN_DELETION_WINDOW_DAYS)
    .max(MAX_DELETION_WINDOW_DAYS)
    .default(MAX_DELETION_WINDOW_DAYS),
});

const createAliasSchema = z.object({ alias: aliasName });
const aliasParamSchema = z.object({ alias: aliasName });

export function createKmsRoutes(service: KmsService) {
  return new Hono()
    .get('/keys', validate('query', listQuerySchema), async (context) => {
      const manager = context.req.valid('query').manager === 'aws' ? 'AWS' : 'CUSTOMER';
      return context.json({ keys: await service.listKeys(manager) });
    })
    .post('/keys', validate('json', createKeySchema), async (context) => {
      const key = await service.createKey(context.req.valid('json'));
      return context.json({ key }, 201);
    })
    .get('/keys/:keyId', async (context) =>
      context.json({ key: await service.getKey(context.req.param('keyId')) }),
    )
    .get('/keys/:keyId/policy', async (context) =>
      context.json({ policy: await service.getPolicy(context.req.param('keyId')) }),
    )
    .put('/keys/:keyId/policy', validate('json', policySchema), async (context) => {
      await service.putPolicy(context.req.param('keyId'), context.req.valid('json').policy);
      return context.body(null, 204);
    })
    .get('/keys/:keyId/tags', async (context) =>
      context.json({ tags: await service.getTags(context.req.param('keyId')) }),
    )
    .put('/keys/:keyId/tags', validate('json', tagsSchema), async (context) => {
      await service.putTags(context.req.param('keyId'), context.req.valid('json').tags);
      return context.body(null, 204);
    })
    .get('/keys/:keyId/rotation', async (context) =>
      context.json({ rotation: await service.getRotation(context.req.param('keyId')) }),
    )
    .put('/keys/:keyId/rotation', validate('json', rotationSchema), async (context) => {
      await service.putRotation(context.req.param('keyId'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .post('/keys/:keyId/rotations', async (context) => {
      await service.rotateNow(context.req.param('keyId'));
      return context.body(null, 204);
    })
    .post('/keys/:keyId/enable', async (context) => {
      await service.enableKey(context.req.param('keyId'));
      return context.body(null, 204);
    })
    .post('/keys/:keyId/disable', async (context) => {
      await service.disableKey(context.req.param('keyId'));
      return context.body(null, 204);
    })
    .post('/keys/:keyId/deletion', validate('json', deletionSchema), async (context) => {
      const deletion = await service.scheduleDeletion(
        context.req.param('keyId'),
        context.req.valid('json').pendingWindowInDays,
      );
      return context.json({ deletion });
    })
    .delete('/keys/:keyId/deletion', async (context) => {
      await service.cancelDeletion(context.req.param('keyId'));
      return context.body(null, 204);
    })
    .get('/keys/:keyId/aliases', async (context) =>
      context.json({ aliases: await service.listKeyAliases(context.req.param('keyId')) }),
    )
    .post('/keys/:keyId/aliases', validate('json', createAliasSchema), async (context) => {
      const alias = await service.createAlias(
        context.req.param('keyId'),
        context.req.valid('json').alias,
      );
      return context.json({ alias }, 201);
    })
    .delete('/aliases/:alias', validate('param', aliasParamSchema), async (context) => {
      await service.deleteAlias(context.req.valid('param').alias);
      return context.body(null, 204);
    });
}
