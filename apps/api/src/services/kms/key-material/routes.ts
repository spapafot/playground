import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { KeyMaterialService } from './key-material-service.js';

// A private RSA_4096 key is about 2.4 KB in DER; leave room for PEM
const MAX_MATERIAL_BASE64_LENGTH = 16384;
// KMS accepts an expiration date at most 365 days after the import
const MAX_EXPIRATION_DAYS = 365;
const MS_PER_DAY = 86_400_000;
const MAX_DESCRIPTION_LENGTH = 256;
const DESCRIPTION_PATTERN = /^[a-zA-Z0-9:/_\s.-]+$/;
const KEY_MATERIAL_ID_PATTERN = /^[a-f0-9]{64}$/;

const expiresAt = z.iso
  .datetime({ offset: true, message: 'Enter the expiration date and time.' })
  .refine((value) => Date.parse(value) > Date.now(), {
    message: 'The expiration date must be in the future.',
  })
  .refine((value) => Date.parse(value) <= Date.now() + MAX_EXPIRATION_DAYS * MS_PER_DAY, {
    message: `The expiration date must be within ${MAX_EXPIRATION_DAYS} days.`,
  });

const importSchema = z.object({
  material: z
    .base64('The key material must be base64.')
    .min(1, 'Choose a key material file.')
    .max(MAX_MATERIAL_BASE64_LENGTH, 'The key material file is too large.'),
  expiresAt: expiresAt.nullable(),
  importType: z.enum(['EXISTING_KEY_MATERIAL', 'NEW_KEY_MATERIAL']),
  description: z
    .string()
    .max(MAX_DESCRIPTION_LENGTH, `Use ${MAX_DESCRIPTION_LENGTH} characters or fewer.`)
    .regex(DESCRIPTION_PATTERN, 'Use only letters, numbers, spaces and these characters: : / _ . -')
    .optional(),
});

const deleteQuerySchema = z.object({
  keyMaterialId: z.string().regex(KEY_MATERIAL_ID_PATTERN, 'Invalid key material ID.').optional(),
});

export function createKeyMaterialRoutes(service: KeyMaterialService) {
  return new Hono()
    .get('/keys/:keyId/key-material', async (context) =>
      context.json({ keyMaterials: await service.listKeyMaterials(context.req.param('keyId')) }),
    )
    .post('/keys/:keyId/key-material', validate('json', importSchema), async (context) => {
      const result = await service.importKeyMaterial(
        context.req.param('keyId'),
        context.req.valid('json'),
      );
      return context.json(result, 201);
    })
    .delete('/keys/:keyId/key-material', validate('query', deleteQuerySchema), async (context) => {
      await service.deleteKeyMaterial(
        context.req.param('keyId'),
        context.req.valid('query').keyMaterialId,
      );
      return context.body(null, 204);
    });
}
