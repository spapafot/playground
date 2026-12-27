import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  getCodeInterpreterSession,
  listBrowserSessions,
  listCodeInterpreterSessions,
  runCode,
  RUNNABLE_LANGUAGES,
  startBrowserSession,
  startCodeInterpreterSession,
  stopBrowserSession,
  stopCodeInterpreterSession,
} from './tool-sessions-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_NAME_LENGTH = 100;
const MIN_TIMEOUT_SECONDS = 60;
const MAX_TIMEOUT_SECONDS = 28_800;
const MAX_CODE_LENGTH = 100_000;

const startSessionSchema = z.object({
  name: z.string().min(1).max(MAX_NAME_LENGTH).optional(),
  timeoutSeconds: z.number().int().min(MIN_TIMEOUT_SECONDS).max(MAX_TIMEOUT_SECONDS),
});

const runCodeSchema = z.object({
  language: z.enum(RUNNABLE_LANGUAGES),
  code: z.string().min(1).max(MAX_CODE_LENGTH),
});

/** The sessions of a browser or a code interpreter, the built-in ones included. */
export const createToolSessionsRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/browsers/:id/sessions', async (c) =>
    c.json({ sessions: await listBrowserSessions(context, c.req.param('id')) }),
  );
  routes.post('/browsers/:id/sessions', validate('json', startSessionSchema), async (c) => {
    const session = await startBrowserSession(context, c.req.param('id'), c.req.valid('json'));
    return c.json({ session }, HTTP_CREATED);
  });
  routes.post('/browsers/:id/sessions/:sessionId/stop', async (c) => {
    await stopBrowserSession(context, c.req.param('id'), c.req.param('sessionId'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/code-interpreters/:id/sessions', async (c) =>
    c.json({ sessions: await listCodeInterpreterSessions(context, c.req.param('id')) }),
  );
  routes.post(
    '/code-interpreters/:id/sessions',
    validate('json', startSessionSchema),
    async (c) => {
      const { id } = c.req.param();
      const session = await startCodeInterpreterSession(context, id, c.req.valid('json'));
      return c.json({ session }, HTTP_CREATED);
    },
  );
  routes.get('/code-interpreters/:id/sessions/:sessionId', async (c) => {
    const { id, sessionId } = c.req.param();
    return c.json({ session: await getCodeInterpreterSession(context, id, sessionId) });
  });
  routes.post('/code-interpreters/:id/sessions/:sessionId/stop', async (c) => {
    await stopCodeInterpreterSession(context, c.req.param('id'), c.req.param('sessionId'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.post(
    '/code-interpreters/:id/sessions/:sessionId/invocations',
    validate('json', runCodeSchema),
    async (c) => {
      const { id, sessionId } = c.req.param();
      return c.json({ result: await runCode(context, id, sessionId, c.req.valid('json')) });
    },
  );

  return routes;
};
