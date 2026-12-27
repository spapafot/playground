import { z } from 'zod';
import { tagsSchema } from '../shared/bedrock-tags.js';
import { kmsKeyArnSchema } from '../shared/kms-key-arn.js';
import { promptCachingSchema, toolConfigurationSchema } from '../shared/tool-configuration.js';

const MAX_DESCRIPTION_LENGTH = 200;
const MAX_IDENTIFIER_LENGTH = 2048;
const MAX_TEXT_LENGTH = 200_000;
const MAX_MESSAGES = 200;
const MAX_STOP_SEQUENCES = 4;
const NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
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
  kmsKeyArn: kmsKeyArnSchema.optional(),
  tags: tagsSchema.optional(),
});

/**
 * The model or agent that runs the prompt, with its inference settings. The settings are chosen for
 * the model, so all of them are saved together. Null means not set.
 */
const settingsSchema = z.object({
  modelId: z.string().trim().min(1).max(MAX_IDENTIFIER_LENGTH).nullable(),
  agentArn: z.string().trim().min(1).max(MAX_IDENTIFIER_LENGTH).nullable(),
  temperature: probabilitySchema,
  topP: probabilitySchema,
  maxTokens: z.number().int().min(1).nullable(),
  stopSequences: z.array(z.string().min(1)).max(MAX_STOP_SEQUENCES),
  additionalModelRequestFields: z.record(z.string(), z.json()).nullable(),
});

/** A field that is left out stays as it is. */
export const updatePromptSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema,
    template: templateSchema,
    settings: settingsSchema,
    toolConfiguration: toolConfigurationSchema,
    caching: promptCachingSchema,
  })
  .partial()
  .extend({
    /** What the form was opened with, for the parts that a save replaces as a whole. */
    loaded: z
      .object({
        template: templateSchema.extend({ messages: z.array(z.unknown()) }).nullable(),
        settings: z.record(z.string(), z.unknown()),
        toolConfiguration: z.record(z.string(), z.unknown()),
        caching: z.string(),
      })
      .partial()
      .optional(),
  });

export const createPromptVersionSchema = z.object({ description: descriptionSchema.optional() });

export type PromptTemplateInput = z.infer<typeof templateSchema>;
export type CreatePromptInput = z.infer<typeof createPromptSchema>;
export type PromptSettingsInput = z.infer<typeof settingsSchema>;
export type UpdatePromptInput = z.infer<typeof updatePromptSchema>;
