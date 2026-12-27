import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createMemoryEvent,
  deleteMemoryEvent,
  EVENT_ROLES,
  listMemoryActors,
  listMemoryEvents,
  listMemorySessions,
} from './memory-events-service.js';
import {
  createMemoryRecord,
  deleteMemoryRecord,
  getMemoryRecord,
  listMemoryRecords,
  updateMemoryRecord,
} from './memory-records-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_ACTOR_ID_LENGTH = 255;
const MAX_SESSION_ID_LENGTH = 100;
const MAX_MESSAGE_LENGTH = 100_000;
const MAX_RECORD_LENGTH = 16_000;
const MAX_NAMESPACE_LENGTH = 1024;
const MAX_QUERY_LENGTH = 10_000;

const actorId = z
  .string()
  .max(MAX_ACTOR_ID_LENGTH)
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9-_/:]*$/,
    'Start with a letter or number; use letters, numbers and - _ / :',
  );
const sessionId = z
  .string()
  .max(MAX_SESSION_ID_LENGTH)
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9-_]*$/,
    'Start with a letter or number; use letters, numbers and - _',
  );
const namespace = z
  .string()
  .max(MAX_NAMESPACE_LENGTH)
  .regex(/^[a-zA-Z0-9/*][a-zA-Z0-9-_/*:]*$/, 'Use letters, numbers and / - _ * :');
const recordText = z.string().min(1).max(MAX_RECORD_LENGTH);

const sessionOfActor = z.object({ actorId, sessionId });

const createEventSchema = z.object({
  actorId,
  sessionId: sessionId.optional(),
  role: z.enum(EVENT_ROLES),
  text: z.string().min(1).max(MAX_MESSAGE_LENGTH),
});

const listRecordsSchema = z.object({
  namespacePath: namespace.default('/'),
  query: z.string().min(1).max(MAX_QUERY_LENGTH).optional(),
});

const createRecordSchema = z.object({
  text: recordText,
  namespace,
  strategyId: z.string().min(1).optional(),
});

const updateRecordSchema = z.object({
  text: recordText,
  loaded: z.object({ text: z.string() }).optional(),
});

/** What a memory holds: the short-term events of its actors and the long-term records. */
export const createMemoryContentsRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/memories/:id/actors', async (c) =>
    c.json({ actors: await listMemoryActors(context, c.req.param('id')) }),
  );
  routes.get('/memories/:id/sessions', validate('query', z.object({ actorId })), async (c) =>
    c.json({
      sessions: await listMemorySessions(context, c.req.param('id'), c.req.valid('query').actorId),
    }),
  );
  routes.get('/memories/:id/events', validate('query', sessionOfActor), async (c) =>
    c.json({ events: await listMemoryEvents(context, c.req.param('id'), c.req.valid('query')) }),
  );
  routes.post('/memories/:id/events', validate('json', createEventSchema), async (c) => {
    const event = await createMemoryEvent(context, c.req.param('id'), c.req.valid('json'));
    return c.json({ event }, HTTP_CREATED);
  });
  routes.delete('/memories/:id/events/:eventId', validate('query', sessionOfActor), async (c) => {
    const { id, eventId } = c.req.param();
    await deleteMemoryEvent(context, id, eventId, c.req.valid('query'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/memories/:id/records', validate('query', listRecordsSchema), async (c) =>
    c.json({ records: await listMemoryRecords(context, c.req.param('id'), c.req.valid('query')) }),
  );
  routes.post('/memories/:id/records', validate('json', createRecordSchema), async (c) => {
    const record = await createMemoryRecord(context, c.req.param('id'), c.req.valid('json'));
    return c.json({ record }, HTTP_CREATED);
  });
  routes.get('/memories/:id/records/:recordId', async (c) => {
    const { id, recordId } = c.req.param();
    return c.json({ record: await getMemoryRecord(context, id, recordId) });
  });
  routes.patch(
    '/memories/:id/records/:recordId',
    validate('json', updateRecordSchema),
    async (c) => {
      const { id, recordId } = c.req.param();
      return c.json({
        record: await updateMemoryRecord(context, id, recordId, c.req.valid('json')),
      });
    },
  );
  routes.delete('/memories/:id/records/:recordId', async (c) => {
    const { id, recordId } = c.req.param();
    await deleteMemoryRecord(context, id, recordId);
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
