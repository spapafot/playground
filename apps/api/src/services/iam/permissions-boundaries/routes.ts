import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { IamContext } from '../iam-context.js';
import { createProtectedEntities } from '../protected-entities/protected-entities-service.js';
import { policyArn } from '../iam-schemas.js';
import {
  type BoundedPrincipalKind,
  removePermissionsBoundary,
  setPermissionsBoundary,
} from './permissions-boundaries-service.js';

const boundarySchema = z.object({ policyArn });

const PREFIXES: Record<BoundedPrincipalKind, string> = { role: '/roles', user: '/users' };

export function createPermissionsBoundaryRoutes(context: IamContext): Hono {
  const routes = new Hono();
  const guard = createProtectedEntities(context);
  for (const [kind, prefix] of Object.entries(PREFIXES) as [BoundedPrincipalKind, string][]) {
    routes.put(
      `${prefix}/:name/permissions-boundary`,
      validate('json', boundarySchema),
      async (c) => {
        const { policyArn: arn } = c.req.valid('json');
        await guard.assertPrincipalChangeable(kind, c.req.param('name'));
        await setPermissionsBoundary(context.iam(), kind, c.req.param('name'), arn);
        return c.body(null, 204);
      },
    );
    routes.delete(`${prefix}/:name/permissions-boundary`, async (c) => {
      await guard.assertPrincipalChangeable(kind, c.req.param('name'));
      await removePermissionsBoundary(context.iam(), kind, c.req.param('name'));
      return c.body(null, 204);
    });
  }
  return routes;
}
