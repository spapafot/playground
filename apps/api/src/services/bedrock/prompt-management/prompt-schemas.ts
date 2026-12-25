import { z } from 'zod';
import { tagsSchema } from '../shared/bedrock-tags.js';

const MAX_DESCRIPTION_LENGTH = 200;
const MAX_MODEL_ID_LENGTH = 2048;
const MAX_TEXT_LENGTH = 200_000;
const MAX_MESSAGES = 200;
const MAX_STOP_SEQUENCES = 4;
const NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
/** Prompts take a key ARN only, not an alias or a key ID. */
const KMS_KEY_ARN_PATTERN = /^arn:aws:kms:[a-z0-9-]+:[0-9]{12}:key\/[a-zA-Z0-9-]{36}$/;
const PROMPT_ID_PATTERN = /^[0-9a-zA-Z]{10}$/;
const VERSION_PATTERN = /^[0-9]{1,5}$/;

const nameSchema = z.string().regex(NAME_PATTERN);
const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH);
const probabilitySchema = z.number().min(0).max(1).nullable();

const templateSchema = z.object({
  system: z.string().max(MAX_TEXT_LENGTH),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().min(1).max(MAX_TEXT_LENGTH),
      }),
    )
    .min(1)
    .max(MAX_MESSAGES),
});

/** The working draft has no number, so a delete of a version never takes it. */
export const promptVersionParamSchema = z.object({
  id: z.string().regex(PROMPT_ID_PATTERN),
  version: z.string().regex(VERSION_PATTERN),
});

export const createPromptSchema = z.object({
  name: nameSchema,
  description: descriptionSchema.optional(),
  kmsKeyArn: z.string().trim().regex(KMS_KEY_ARN_PATTERN).optional(),
  tags: tagsSchema.optional(),
});

/** A field that is left out stays as it is. Null removes an inference setting. */
export const updatePromptSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema,
    modelId: z.string().trim().min(1).max(MAX_MODEL_ID_LENGTH),
    template: templateSchema,
    temperature: probabilitySchema,
    topP: probabilitySchema,
    maxTokens: z.number().int().min(1).nullable(),
    stopSequences: z.array(z.string().min(1)).max(MAX_STOP_SEQUENCES),
    additionalModelRequestFields: z.record(z.string(), z.json()).nullable(),
  })
  .partial()
  .extend({
    /** What the form was opened with, for the parts that a save replaces as a whole. */
    loaded: z
      .object({
        template: templateSchema.extend({ messages: z.array(z.unknown()) }).nullable(),
        additionalModelRequestFields: z.record(z.string(), z.json()).nullable(),
      })
      .partial()
      .optional(),
  });

export const createPromptVersionSchema = z.object({ description: descriptionSchema.optional() });

export type PromptTemplateInput = z.infer<typeof templateSchema>;
export type CreatePromptInput = z.infer<typeof createPromptSchema>;
export type UpdatePromptInput = z.infer<typeof updatePromptSchema>;
