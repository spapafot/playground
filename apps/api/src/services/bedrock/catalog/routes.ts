import { Hono } from 'hono';
import { stream } from 'hono/streaming';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { listFoundationModels } from '../shared/shared-service.js';
import { promptCachingSchema, toolConfigurationSchema } from '../shared/tool-configuration.js';
import { converse, converseStream, countTokens, getFoundationModel } from './catalog-service.js';

/** A model ARN or an inference profile ARN fits easily; AWS allows up to 2048 characters. */
const MAX_MODEL_ID_LENGTH = 2048;
/** Bounds the request size; the playground sends the whole conversation on every Run. */
const MAX_TEXT_LENGTH = 200_000;
const MAX_MESSAGES = 200;
/** Converse's limit for stopSequences (InferenceConfiguration). */
const MAX_STOP_SEQUENCES = 2500;

const modelIdSchema = z.string().trim().min(1).max(MAX_MODEL_ID_LENGTH);

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(MAX_TEXT_LENGTH),
});

const conversationFields = {
  modelId: modelIdSchema,
  system: z.string().max(MAX_TEXT_LENGTH).optional(),
  messages: z.array(messageSchema).min(1).max(MAX_MESSAGES),
};

const converseSchema = z.object({
  ...conversationFields,
  inferenceConfig: z
    .object({
      temperature: z.number().min(0).max(1).optional(),
      topP: z.number().min(0).max(1).optional(),
      maxTokens: z.number().int().min(1).optional(),
      stopSequences: z.array(z.string().min(1)).max(MAX_STOP_SEQUENCES).optional(),
    })
    .optional(),
  additionalModelRequestFields: z.record(z.string(), z.json()).optional(),
});

/** The prompt builder also sends the tools of the prompt and what of it is cached. */
const promptRunSchema = converseSchema.extend({
  toolConfiguration: toolConfigurationSchema.optional(),
  caching: promptCachingSchema.optional(),
});

const countTokensSchema = z.object(conversationFields);

/** Model catalog details, the playground and the prompt builder (Converse) and the tokenizer (CountTokens). */
export const createCatalogRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/foundation-models', async (c) =>
    c.json({ models: await listFoundationModels(context) }),
  );

  // Model ids hold ":" (anthropic.claude-3-haiku-20240307-v1:0): one URL-encoded segment
  routes.get('/foundation-models/:modelId', async (c) =>
    c.json({ model: await getFoundationModel(context, c.req.param('modelId')) }),
  );

  routes.post('/runtime/converse', validate('json', promptRunSchema), async (c) =>
    c.json({ reply: await converse(context, c.req.valid('json')) }),
  );

  // One JSON object a line. The signal fires when the browser closes the connection
  routes.post('/runtime/converse-stream', validate('json', converseSchema), async (c) => {
    const events = await converseStream(context, c.req.valid('json'), c.req.raw.signal);
    c.header('Content-Type', 'application/x-ndjson');
    return stream(c, async (output) => {
      for await (const event of events) await output.writeln(JSON.stringify(event));
    });
  });

  routes.post('/runtime/count-tokens', validate('json', countTokensSchema), async (c) =>
    c.json(await countTokens(context, c.req.valid('json'))),
  );

  return routes;
};
