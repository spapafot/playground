import { Hono } from 'hono';
import type { SnsAreaRoutes } from '../sns-context.js';
import { listTopicIntegrations } from './integrations-service.js';

export const createIntegrationRoutes: SnsAreaRoutes = (sns) =>
  new Hono().get('/topics/:arn/integrations', async (context) =>
    context.json({ integrations: await listTopicIntegrations(sns, context.req.param('arn')) }),
  );
