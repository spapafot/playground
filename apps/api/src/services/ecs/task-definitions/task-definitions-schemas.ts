import { z } from 'zod';

const FAMILY_PATTERN = /^[a-zA-Z0-9_-]{1,255}$/;
const MAX_CONTAINERS = 10;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

const familySchema = z
  .string()
  .regex(
    FAMILY_PATTERN,
    'Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed.',
  );

export const familyStatusQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'ALL']).default('ACTIVE'),
});

export const registerQuerySchema = z.object({
  createLogGroups: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export const familyParamSchema = z.object({ family: familySchema });

export const revisionParamSchema = z.object({
  family: familySchema,
  revision: z.coerce.number().int().positive(),
});

/**
 * The RegisterTaskDefinition request as the SDK names it. Only what Playground relies on is
 * checked here; every other member passes through and the emulator validates it. Read-only
 * members of a described task definition (revision, status ...) are not request members, so the
 * SDK leaves them out of the call.
 */
export const registerTaskDefinitionSchema = z.looseObject({
  family: familySchema,
  containerDefinitions: z
    .array(z.looseObject({ name: z.string().min(1), image: z.string().min(1) }))
    .min(1)
    .max(MAX_CONTAINERS),
  tags: z
    .array(
      z.object({
        key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
        value: z.string().max(MAX_TAG_VALUE_LENGTH),
      }),
    )
    .max(MAX_TAGS)
    .optional(),
});

export const tagsBodySchema = z.object({
  tags: z
    .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
    .refine((tags) => Object.keys(tags).length <= MAX_TAGS, `At most ${MAX_TAGS} tags.`),
});
