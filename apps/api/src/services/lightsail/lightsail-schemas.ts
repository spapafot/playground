import { z } from 'zod';

const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_RESOURCE_NAME_LENGTH = 255;
/**
 * Lightsail's ResourceName: starts and ends with a letter or digit, with letters, digits,
 * underscores and hyphens between (instances, disks, static IPs, key pairs, databases).
 */
export const RESOURCE_NAME_PATTERN = /^\w[\w-]*\w$/;
export const RESOURCE_NAME_MESSAGE =
  'Use letters, numbers, underscores and hyphens; start and end with a letter or number';

export const resourceNameSchema = z
  .string()
  .min(2)
  .max(MAX_RESOURCE_NAME_LENGTH)
  .regex(RESOURCE_NAME_PATTERN, RESOURCE_NAME_MESSAGE);

export const tagInputSchema = z.object({
  key: z.string().trim().min(1).max(MAX_TAG_KEY_LENGTH),
  value: z.string().max(MAX_TAG_VALUE_LENGTH).optional(),
});

export const tagsInputSchema = z
  .array(tagInputSchema)
  .max(MAX_TAG_COUNT)
  .refine((tags) => new Set(tags.map((tag) => tag.key)).size === tags.length, {
    message: 'Tag keys must be unique',
  });

/** The :name path segment every resource route uses; Hono decodes it. */
export const nameParamSchema = z.object({ name: z.string().min(1) });
