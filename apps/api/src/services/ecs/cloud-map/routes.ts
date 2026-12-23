import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EcsContext } from '../ecs-context.js';
import { namespaceSchema } from './namespace-schema.js';
import { listNamespaceMembers, listNamespaces } from './namespaces-service.js';

/** The Cloud Map namespaces that Service Connect uses, and who is in one. */
export function createCloudMapRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get('/namespaces', async (c) => c.json({ namespaces: await listNamespaces(context) }));

  // A query parameter, because a service may name its namespace by ARN, which holds slashes
  routes.get(
    '/namespace-members',
    validate('query', z.object({ namespace: namespaceSchema })),
    async (c) =>
      c.json({ members: await listNamespaceMembers(context, c.req.valid('query').namespace) }),
  );

  return routes;
}
