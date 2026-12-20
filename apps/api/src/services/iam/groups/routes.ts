import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { MAX_GROUP_NAME_LENGTH, entityName, iamPath, policyArns } from '../iam-schemas.js';
import type { IamService } from '../iam-service.js';
import { addPrincipalPolicyRoutes } from '../principal-policy-routes.js';

const createGroupSchema = z.object({
  groupName: entityName(MAX_GROUP_NAME_LENGTH),
  path: iamPath.optional(),
  userNames: z.array(z.string().min(1)).optional(),
  policyArns: policyArns.optional(),
});

const updateGroupSchema = z
  .object({
    newGroupName: entityName(MAX_GROUP_NAME_LENGTH).optional(),
    newPath: iamPath.optional(),
  })
  .refine((body) => body.newGroupName !== undefined || body.newPath !== undefined, {
    message: 'Give a new name or a new path',
  });

const userNamesBodySchema = z.object({ userNames: z.array(z.string().min(1)).min(1) });

export function createGroupRoutes(service: IamService): Hono {
  const routes = new Hono();
  routes.get('/groups', async (context) => context.json({ groups: await service.listGroups() }));
  routes.post('/groups', validate('json', createGroupSchema), async (context) =>
    context.json({ group: await service.createGroup(context.req.valid('json')) }, 201),
  );
  routes.get('/groups/:name', async (context) =>
    context.json({ group: await service.getGroup(context.req.param('name')) }),
  );
  routes.patch('/groups/:name', validate('json', updateGroupSchema), async (context) => {
    await service.updateGroup(context.req.param('name'), context.req.valid('json'));
    return context.body(null, 204);
  });
  routes.delete('/groups/:name', async (context) => {
    await service.deleteGroup(context.req.param('name'));
    return context.body(null, 204);
  });
  routes.post('/groups/:name/users', validate('json', userNamesBodySchema), async (context) => {
    await service.addUsersToGroup(context.req.param('name'), context.req.valid('json').userNames);
    return context.body(null, 204);
  });
  routes.delete('/groups/:name/users/:userName', async (context) => {
    await service.removeUserFromGroup(context.req.param('userName'), context.req.param('name'));
    return context.body(null, 204);
  });
  addPrincipalPolicyRoutes(routes, '/groups', 'group', service);
  return routes;
}
