import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  MAX_ENTITY_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  entityName,
  policyDocument,
  tagsSchema,
  iamPath,
  policyArn,
  policyArns,
  sessionDuration,
  documentSchema,
  inlinePolicySchema,
  tagsBodySchema,
} from '../iam-schemas.js';
import type { IamService } from '../iam-service.js';
import { addPrincipalPolicyRoutes } from '../principal-policy-routes.js';

const createRoleSchema = z.object({
  roleName: entityName(MAX_ENTITY_NAME_LENGTH),
  trustPolicy: policyDocument,
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  path: iamPath.optional(),
  maxSessionDuration: sessionDuration.optional(),
  tags: tagsSchema.optional(),
  policyArns: policyArns.optional(),
  permissionsBoundaryArn: policyArn.optional(),
  inlinePolicy: inlinePolicySchema.optional(),
});

const updateRoleSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  maxSessionDuration: sessionDuration.optional(),
  /** The summary that the dialog was opened with: only the difference is saved. */
  loaded: z
    .object({ description: z.string().optional(), maxSessionDuration: z.number().optional() })
    .optional(),
});

const updateTrustPolicySchema = documentSchema.extend({
  /** The policy that the page was opened with. */
  loaded: z.string().optional(),
});

export function createRoleRoutes(service: IamService): Hono {
  const routes = new Hono();
  routes.get('/roles', async (context) => context.json({ roles: await service.listRoles() }));
  routes.post('/roles', validate('json', createRoleSchema), async (context) =>
    context.json({ role: await service.createRole(context.req.valid('json')) }, 201),
  );
  routes.get('/roles/:name', async (context) =>
    context.json({ role: await service.getRole(context.req.param('name')) }),
  );
  routes.patch('/roles/:name', validate('json', updateRoleSchema), async (context) => {
    const { loaded, ...summary } = context.req.valid('json');
    await service.updateRole(context.req.param('name'), summary, loaded);
    return context.body(null, 204);
  });
  routes.put(
    '/roles/:name/trust-policy',
    validate('json', updateTrustPolicySchema),
    async (context) => {
      const { document, loaded } = context.req.valid('json');
      await service.updateTrustPolicy(context.req.param('name'), document, loaded);
      return context.body(null, 204);
    },
  );
  routes.put('/roles/:name/tags', validate('json', tagsBodySchema), async (context) => {
    await service.setRoleTags(context.req.param('name'), context.req.valid('json'));
    return context.body(null, 204);
  });
  routes.post('/roles/:name/revoke-sessions', async (context) => {
    await service.revokeSessions(context.req.param('name'));
    return context.body(null, 204);
  });
  routes.delete('/roles/:name', async (context) => {
    await service.deleteRole(context.req.param('name'));
    return context.body(null, 204);
  });
  addPrincipalPolicyRoutes(routes, '/roles', 'role', service);
  return routes;
}
