import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { saveTagsSchema, tagsSchema } from '../common-schemas.js';
import type { ApiKeysService } from './api-keys-service.js';

const MAX_NAME_LENGTH = 1024;
const MAX_DESCRIPTION_LENGTH = 1024;
/** API Gateway takes key values of 20 to 128 characters. */
const MIN_KEY_VALUE_LENGTH = 20;
const MAX_KEY_VALUE_LENGTH = 128;
/** ImportApiKeys reads at most 6 MB of CSV. */
const MAX_IMPORT_LENGTH = 6 * 1024 * 1024;
// Printable ASCII without spaces, which API Gateway accepts in a key value
const KEY_VALUE_PATTERN = /^[\x21-\x7e]+$/;

const name = z.string().trim().min(1, 'Enter a name').max(MAX_NAME_LENGTH);
const description = z.string().max(MAX_DESCRIPTION_LENGTH);

export const createApiKeySchema = z.object({
  name,
  description,
  enabled: z.boolean(),
  value: z
    .string()
    .min(MIN_KEY_VALUE_LENGTH, `Enter at least ${MIN_KEY_VALUE_LENGTH} characters`)
    .max(MAX_KEY_VALUE_LENGTH)
    .regex(KEY_VALUE_PATTERN, 'Use printable characters without spaces')
    .optional(),
  tags: tagsSchema.shape.tags,
});

/** Only the settings that change. */
export const updateApiKeySchema = z.object({ name, description, enabled: z.boolean() }).partial();

export const importApiKeysSchema = z.object({
  csv: z.string().trim().min(1, 'Enter the keys as CSV').max(MAX_IMPORT_LENGTH),
  failOnWarnings: z.boolean(),
});

const keyParams = z.object({ keyId: z.string().min(1) });

/** API keys of REST APIs (/api-keys). */
export function createApiKeyRoutes(service: ApiKeysService) {
  return new Hono()
    .get('/', async (context) => context.json({ apiKeys: await service.listApiKeys() }))
    .post('/', validate('json', createApiKeySchema), async (context) => {
      const apiKey = await service.createApiKey(context.req.valid('json'));
      return context.json({ apiKey }, 201);
    })
    .post('/import', validate('json', importApiKeysSchema), async (context) => {
      const { csv, failOnWarnings } = context.req.valid('json');
      return context.json(await service.importApiKeys(csv, failOnWarnings), 201);
    })
    .get('/:keyId', validate('param', keyParams), async (context) =>
      context.json({ apiKey: await service.getApiKey(context.req.valid('param').keyId) }),
    )
    .put(
      '/:keyId',
      validate('param', keyParams),
      validate('json', updateApiKeySchema),
      async (context) => {
        const apiKey = await service.updateApiKey(
          context.req.valid('param').keyId,
          context.req.valid('json'),
        );
        return context.json({ apiKey });
      },
    )
    .put(
      '/:keyId/tags',
      validate('param', keyParams),
      validate('json', saveTagsSchema),
      async (context) => {
        const { tags, loaded } = context.req.valid('json');
        await service.setApiKeyTags(context.req.valid('param').keyId, tags, loaded);
        return context.body(null, 204);
      },
    )
    .delete('/:keyId', validate('param', keyParams), async (context) => {
      await service.deleteApiKey(context.req.valid('param').keyId);
      return context.body(null, 204);
    });
}
