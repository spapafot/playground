import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import {
  isJsonObject,
  MAX_ARN_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_KEY_IDENTIFIER_LENGTH,
  NAME_CHARACTERS,
  replaceTagsSchema,
  RESERVED_SOURCE_PREFIX,
  tagsSchema,
  validationError,
} from '../schemas.js';
import { busLoggingChangeSchema, busLoggingSchema } from './bus-logging.js';
import {
  createEventBus,
  deleteEventBus,
  deleteEventBusPolicy,
  getEventBus,
  isDefaultEventBus,
  listEventBuses,
  setEventBusPolicy,
  setEventBusTags,
  updateEventBus,
} from './bus-service.js';

const MAX_EVENT_BUS_NAME_LENGTH = 256;
const MAX_POLICY_LENGTH = 10_240;

const settingsSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  kmsKeyIdentifier: z.string().min(1).max(MAX_KEY_IDENTIFIER_LENGTH).optional(),
  deadLetterQueueArn: z
    .string()
    .max(MAX_ARN_LENGTH)
    .startsWith('arn:', 'Queue ARNs start with "arn:"')
    .optional(),
  logging: busLoggingSchema.optional(),
});

const updateEventBusSchema = settingsSchema.extend({
  logging: busLoggingChangeSchema.optional(),
  // Only compared, so a stored value that the form would refuse doesn't block a save
  loaded: z
    .object({
      description: z.string().optional(),
      kmsKeyIdentifier: z.string().optional(),
      deadLetterQueueArn: z.string().optional(),
      logging: busLoggingChangeSchema.optional(),
    })
    .optional(),
});

// The text of the policy that the page was opened with, null for no policy
const loadedPolicySchema = z.string().nullable().optional();

const policySchema = z.object({
  loaded: loadedPolicySchema,
  policy: z
    .string()
    .max(MAX_POLICY_LENGTH)
    .refine(isJsonObject, 'The policy must be a JSON object'),
});

const policyDeletionSchema = z.object({ loaded: loadedPolicySchema });

const createEventBusSchema = settingsSchema.extend({
  name: z
    .string()
    .min(1)
    .max(MAX_EVENT_BUS_NAME_LENGTH)
    .regex(NAME_CHARACTERS, 'Event bus names use letters, numbers, ., - and _')
    .refine((name) => !isDefaultEventBus(name), 'The name "default" is reserved')
    .refine((name) => !name.startsWith(RESERVED_SOURCE_PREFIX), 'Names cannot start with "aws."'),
  tags: tagsSchema.optional(),
});

export const createBusRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/buses', async (context) =>
      context.json({ eventBuses: await listEventBuses(eventbridge) }),
    )
    .post('/buses', validate('json', createEventBusSchema), async (context) => {
      const arn = await createEventBus(eventbridge, context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/buses/:bus', async (context) =>
      context.json({ eventBus: await getEventBus(eventbridge, context.req.param('bus')) }),
    )
    .put('/buses/:bus', validate('json', updateEventBusSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      const arn = await updateEventBus(eventbridge, context.req.param('bus'), settings, loaded);
      return context.json({ arn });
    })
    .put('/buses/:bus/policy', validate('json', policySchema), async (context) => {
      const { policy, loaded } = context.req.valid('json');
      await setEventBusPolicy(eventbridge, context.req.param('bus'), policy, loaded);
      return context.body(null, 204);
    })
    .delete('/buses/:bus/policy', validate('json', policyDeletionSchema), async (context) => {
      const { loaded } = context.req.valid('json');
      await deleteEventBusPolicy(eventbridge, context.req.param('bus'), loaded);
      return context.body(null, 204);
    })
    .delete('/buses/:bus', async (context) => {
      const eventBusName = context.req.param('bus');
      if (isDefaultEventBus(eventBusName)) {
        return context.json(validationError("The default event bus can't be deleted."), 400);
      }
      await deleteEventBus(eventbridge, eventBusName);
      return context.body(null, 204);
    })
    .put('/buses/:bus/tags', validate('json', replaceTagsSchema), async (context) => {
      await setEventBusTags(eventbridge, context.req.param('bus'), context.req.valid('json'));
      return context.body(null, 204);
    });
