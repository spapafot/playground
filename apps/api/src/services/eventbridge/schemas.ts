import { z } from 'zod';

const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const RESERVED_TAG_PREFIX = 'aws:';
export const RESERVED_SOURCE_PREFIX = 'aws.';
export const MAX_DESCRIPTION_LENGTH = 512;
export const MAX_EVENT_PATTERN_LENGTH = 4096;
export const MAX_ARN_LENGTH = 1600;
export const MAX_KEY_IDENTIFIER_LENGTH = 2048;
export const NAME_CHARACTERS = /^[A-Za-z0-9._-]+$/;

export function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

export const tagsSchema = z.record(
  z
    .string()
    .min(1)
    .max(MAX_TAG_KEY_LENGTH)
    .refine((key) => !key.startsWith(RESERVED_TAG_PREFIX), 'Tag keys cannot start with "aws:"'),
  z.string().max(MAX_TAG_VALUE_LENGTH),
);

/** The tags that a page was opened with. They can include those of AWS, which no form edits. */
export const loadedTagsSchema = z.record(z.string(), z.string());

export const replaceTagsSchema = z.object({
  tags: tagsSchema,
  loaded: loadedTagsSchema.optional(),
});

export function validationError(message: string) {
  return { error: { code: 'ValidationException', message } };
}
