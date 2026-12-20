import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { IamContext } from '../iam-context.js';
import { getLastAccessed } from './last-accessed-service.js';

const ENTITY_ARN_PATTERN = /^arn:aws:iam::(\d{12}|aws):(user|group|role|policy)\/.+$/;

const lastAccessedQuerySchema = z.object({
  arn: z.string().regex(ENTITY_ARN_PATTERN, 'Enter the ARN of a user, user group, role or policy'),
});

export function createLastAccessedRoutes(context: IamContext): Hono {
  const routes = new Hono();
  routes.get('/last-accessed', validate('query', lastAccessedQuerySchema), async (c) =>
    c.json({ lastAccessed: await getLastAccessed(context, c.req.valid('query').arn) }),
  );
  return routes;
}
