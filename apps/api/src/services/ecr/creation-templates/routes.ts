import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { policyTextSchema } from '../policy-text.js';
import { REGISTRY_PREFIX_PATTERN } from '../registry-prefix.js';
import {
  MAX_KMS_KEY_LENGTH,
  MAX_REPOSITORY_POLICY_LENGTH,
  tagMutabilityFields,
} from '../repository-schema.js';
import type { TemplatesService } from './templates-service.js';

const MAX_PREFIX_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 256;
const MAX_LIFECYCLE_POLICY_LENGTH = 30720;
const MAX_TAGS = 50;
const KEY_ARN_PATTERN = /^arn:aws(?:-\w+)*:kms:[\w-]+:\d{12}:key\/\S+$/;

const templateFields = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH).default(''),
  appliedFor: z
    .array(z.enum(['PULL_THROUGH_CACHE', 'REPLICATION', 'CREATE_ON_PUSH']))
    .min(1, 'Choose at least one'),
  ...tagMutabilityFields,
  encryptionType: z.enum(['AES256', 'KMS', 'KMS_DSSE']).default('AES256'),
  kmsKey: z
    .string()
    .max(MAX_KMS_KEY_LENGTH)
    .regex(KEY_ARN_PATTERN, 'A template takes the ARN of a key, not its ID or alias')
    .optional(),
  repositoryPolicy: policyTextSchema(MAX_REPOSITORY_POLICY_LENGTH).nullable().default(null),
  lifecyclePolicy: policyTextSchema(MAX_LIFECYCLE_POLICY_LENGTH).nullable().default(null),
  tags: z
    .record(z.string().min(1), z.string())
    .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
      message: `Use at most ${MAX_TAGS} tags`,
    })
    .default({}),
};

function hasKeyType(input: { kmsKey?: string; encryptionType: string }): boolean {
  return input.kmsKey === undefined || input.encryptionType !== 'AES256';
}
const KEY_TYPE_ISSUE = { path: ['kmsKey'], message: 'A key needs an encryption type with KMS' };

const updateSchema = z
  .object({
    ...templateFields,
    /** The template as this API answered it to the page, only to compare it. */
    loaded: z.record(z.string(), z.unknown()),
  })
  .refine(hasKeyType, KEY_TYPE_ISSUE);
const createSchema = z
  .object({
    prefix: z
      .string()
      .min(1)
      .max(MAX_PREFIX_LENGTH)
      .regex(REGISTRY_PREFIX_PATTERN, 'Use lowercase letters, numbers, and ._-/ between them'),
    ...templateFields,
  })
  .refine(hasKeyType, KEY_TYPE_ISSUE);

export function createTemplatesRoutes(service: TemplatesService) {
  return new Hono()
    .get('/registry/creation-templates', async (context) =>
      context.json({ creationTemplates: await service.listTemplates() }),
    )
    .post('/registry/creation-templates', validate('json', createSchema), async (context) => {
      const { prefix, ...input } = context.req.valid('json');
      return context.json({ creationTemplate: await service.createTemplate(prefix, input) }, 201);
    })
    .get('/registry/creation-templates/:prefix', async (context) =>
      context.json({ creationTemplate: await service.getTemplate(context.req.param('prefix')) }),
    )
    .put(
      '/registry/creation-templates/:prefix',
      validate('json', updateSchema),
      async (context) => {
        const { loaded, ...input } = context.req.valid('json');
        await service.updateTemplate(context.req.param('prefix'), input, loaded);
        return context.body(null, 204);
      },
    )
    .delete('/registry/creation-templates/:prefix', async (context) => {
      await service.deleteTemplate(context.req.param('prefix'));
      return context.body(null, 204);
    });
}
