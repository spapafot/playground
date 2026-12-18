import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import { isJsonObject, MAX_EVENT_PATTERN_LENGTH, RESERVED_SOURCE_PREFIX } from '../schemas.js';
import { putEvents, testEventPattern } from './event-service.js';

const MAX_EVENT_ENTRIES = 10;
const MAX_EVENT_SOURCE_LENGTH = 256;
const MAX_DETAIL_TYPE_LENGTH = 128;

const putEventsSchema = z.object({
  entries: z
    .array(
      z.object({
        eventBusName: z.string().min(1),
        source: z
          .string()
          .min(1)
          .max(MAX_EVENT_SOURCE_LENGTH)
          .refine(
            (source) => !source.startsWith(RESERVED_SOURCE_PREFIX),
            'Event sources cannot start with "aws."',
          ),
        detailType: z.string().min(1).max(MAX_DETAIL_TYPE_LENGTH),
        detail: z.string().refine(isJsonObject, 'The event detail must be a JSON object'),
        resources: z.array(z.string().min(1)).optional(),
      }),
    )
    .min(1)
    .max(MAX_EVENT_ENTRIES),
});

const testEventPatternSchema = z.object({
  eventPattern: z.string().min(1).max(MAX_EVENT_PATTERN_LENGTH),
  event: z.record(z.string(), z.unknown()),
});

export const createEventRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .post('/events', validate('json', putEventsSchema), async (context) =>
      context.json(await putEvents(eventbridge, context.req.valid('json').entries)),
    )
    .post('/test-event-pattern', validate('json', testEventPatternSchema), async (context) => {
      const { eventPattern, event } = context.req.valid('json');
      return context.json({ matches: await testEventPattern(eventbridge, eventPattern, event) });
    });
