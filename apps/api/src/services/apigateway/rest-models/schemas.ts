import { z } from 'zod';

const MAX_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1024;
const MODEL_NAME_PATTERN = /^[A-Za-z0-9]+$/;
const CONTENT_TYPE_PATTERN = /^[\w.+-]+\/[\w.+*-]+$/;

function isJsonObject(value: string): boolean {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

const modelSchema = z.string().refine(isJsonObject, 'Enter the model schema as a JSON object');
const modelDescription = z.string().max(MAX_DESCRIPTION_LENGTH);

export const modelName = z
  .string()
  .min(1, 'Enter a model name')
  .max(MAX_NAME_LENGTH)
  .regex(MODEL_NAME_PATTERN, 'Model names use only letters and numbers');

export const createModelSchema = z.object({
  name: modelName,
  description: modelDescription,
  contentType: z
    .string()
    .regex(CONTENT_TYPE_PATTERN, 'Enter a content type such as application/json'),
  schema: modelSchema,
});

/** Only the fields that change. */
export const updateModelSchema = z.object({
  description: modelDescription.optional(),
  schema: modelSchema.optional(),
});
