import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  MAX_ENTITY_NAME_LENGTH,
  entityName,
  tagsSchema,
  iamPath,
  policyArn,
  policyArns,
  tagsBodySchema,
} from '../iam-schemas.js';
import type { IamService } from '../iam-service.js';
import { addPrincipalPolicyRoutes } from '../principal-policy-routes.js';
import { consoleAccessSchema } from '../user-credentials/routes.js';

const createUserSchema = z.object({
  userName: entityName(MAX_ENTITY_NAME_LENGTH),
  path: iamPath.optional(),
  tags: tagsSchema.optional(),
  groupNames: z.array(z.string().min(1)).optional(),
  policyArns: policyArns.optional(),
  permissionsBoundaryArn: policyArn.optional(),
  consoleAccess: consoleAccessSchema.optional(),
  copyPermissionsFrom: z.string().min(1).optional(),
});

const groupNamesBodySchema = z.object({ groupNames: z.array(z.string().min(1)).min(1) });

export function createUserRoutes(service: IamService): Hono {
  const routes = new Hono();
  routes.get('/users', async (context) => context.json({ users: await service.listUsers() }));
  routes.post('/users', validate('json', createUserSchema), async (context) =>
    context.json(await service.createUser(context.req.valid('json')), 201),
  );
  routes.get('/users/:name', async (context) =>
    context.json({ user: await service.getUser(context.req.param('name')) }),
  );
  routes.delete('/users/:name', async (context) => {
    await service.deleteUser(context.req.param('name'));
    return context.body(null, 204);
  });
  routes.put('/users/:name/tags', validate('json', tagsBodySchema), async (context) => {
    await service.setUserTags(context.req.param('name'), context.req.valid('json').tags);
    return context.body(null, 204);
  });
  routes.post('/users/:name/groups', validate('json', groupNamesBodySchema), async (context) => {
    await service.addUserToGroups(context.req.param('name'), context.req.valid('json').groupNames);
    return context.body(null, 204);
  });
  routes.delete('/users/:name/groups/:groupName', async (context) => {
    await service.removeUserFromGroup(context.req.param('name'), context.req.param('groupName'));
    return context.body(null, 204);
  });
  addPrincipalPolicyRoutes(routes, '/users', 'user', service);
  return routes;
}
