import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import type { PrincipalKind } from './iam-mappers.js';
import type { IamService } from './iam-service.js';

const MAX_ENTITY_NAME_LENGTH = 64;
const MAX_GROUP_NAME_LENGTH = 128;
const MAX_POLICY_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_ACCESS_KEY_DESCRIPTION_LENGTH = 256;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_TAGS = 50;
const MIN_SESSION_DURATION_SECONDS = 3600;
const MAX_SESSION_DURATION_SECONDS = 43200;
const ENTITY_NAME_PATTERN = /^[\w+=,.@-]+$/;
const PATH_PATTERN = /^\/([\x21-\x7e]*\/)?$/;
const ENTITY_NAME_MESSAGE = "Use alphanumeric and '+=,.@-_' characters";

function entityName(maxLength: number) {
  return z.string().min(1).max(maxLength).regex(ENTITY_NAME_PATTERN, ENTITY_NAME_MESSAGE);
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

const policyDocument = z.string().min(1).refine(isJson, 'Enter a valid JSON policy document');
const tagsSchema = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, `At most ${MAX_TAGS} tags`);
const iamPath = z.string().regex(PATH_PATTERN, 'A path starts and ends with /');
const policyArns = z.array(z.string().startsWith('arn:', 'Enter a policy ARN'));
const sessionDuration = z
  .number()
  .int()
  .min(MIN_SESSION_DURATION_SECONDS)
  .max(MAX_SESSION_DURATION_SECONDS);

const createRoleSchema = z.object({
  roleName: entityName(MAX_ENTITY_NAME_LENGTH),
  trustPolicy: policyDocument,
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  path: iamPath.optional(),
  maxSessionDuration: sessionDuration.optional(),
  tags: tagsSchema.optional(),
  policyArns: policyArns.optional(),
});

const updateRoleSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  maxSessionDuration: sessionDuration.optional(),
});

const documentSchema = z.object({ document: policyDocument });
const tagsBodySchema = z.object({ tags: tagsSchema });
const policyArnsBodySchema = z.object({ policyArns: policyArns.min(1) });

const createPolicySchema = z.object({
  policyName: entityName(MAX_POLICY_NAME_LENGTH),
  document: policyDocument,
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  path: iamPath.optional(),
  tags: tagsSchema.optional(),
});

const createPolicyVersionSchema = z.object({
  document: policyDocument,
  setAsDefault: z.boolean().default(true),
});

const defaultVersionSchema = z.object({ versionId: z.string().min(1) });

const createUserSchema = z.object({
  userName: entityName(MAX_ENTITY_NAME_LENGTH),
  path: iamPath.optional(),
  tags: tagsSchema.optional(),
  groupNames: z.array(z.string().min(1)).optional(),
  policyArns: policyArns.optional(),
});

const groupNamesBodySchema = z.object({ groupNames: z.array(z.string().min(1)).min(1) });
const userNamesBodySchema = z.object({ userNames: z.array(z.string().min(1)).min(1) });

const createAccessKeySchema = z.object({
  description: z.string().max(MAX_ACCESS_KEY_DESCRIPTION_LENGTH).optional(),
});

const updateAccessKeySchema = z.object({ status: z.enum(['Active', 'Inactive']) });

const createGroupSchema = z.object({
  groupName: entityName(MAX_GROUP_NAME_LENGTH),
  path: iamPath.optional(),
  userNames: z.array(z.string().min(1)).optional(),
  policyArns: policyArns.optional(),
});

/** Policy routes shared by roles, users and groups, mounted under /<plural>/:name. */
function addPrincipalPolicyRoutes(
  routes: Hono,
  prefix: string,
  kind: PrincipalKind,
  service: IamService,
): void {
  // Users also inherit their groups' policies, which the console lists on the same tab
  routes.get(`${prefix}/:name/policies`, async (context) => {
    const name = context.req.param('name');
    const policies =
      kind === 'user'
        ? await service.listUserPolicies(name)
        : await service.listPrincipalPolicies(kind, name);
    return context.json({ policies });
  });
  routes.post(
    `${prefix}/:name/policies`,
    validate('json', policyArnsBodySchema),
    async (context) => {
      const { policyArns: arns } = context.req.valid('json');
      await service.attachPolicies(kind, context.req.param('name'), arns);
      return context.body(null, 204);
    },
  );
  routes.delete(`${prefix}/:name/policies/:policyArn`, async (context) => {
    await service.detachPolicy(kind, context.req.param('name'), context.req.param('policyArn'));
    return context.body(null, 204);
  });
  routes.get(`${prefix}/:name/inline-policies/:policyName`, async (context) =>
    context.json({
      policy: await service.getInlinePolicy(
        kind,
        context.req.param('name'),
        context.req.param('policyName'),
      ),
    }),
  );
  routes.put(
    `${prefix}/:name/inline-policies/:policyName`,
    validate('json', documentSchema),
    async (context) => {
      const policyName = context.req.param('policyName');
      if (!ENTITY_NAME_PATTERN.test(policyName) || policyName.length > MAX_POLICY_NAME_LENGTH) {
        return context.json(
          { error: { code: 'VALIDATION_ERROR', message: `policyName: ${ENTITY_NAME_MESSAGE}` } },
          400,
        );
      }
      const { document } = context.req.valid('json');
      await service.putInlinePolicy(kind, context.req.param('name'), policyName, document);
      return context.body(null, 204);
    },
  );
  routes.delete(`${prefix}/:name/inline-policies/:policyName`, async (context) => {
    await service.deleteInlinePolicy(
      kind,
      context.req.param('name'),
      context.req.param('policyName'),
    );
    return context.body(null, 204);
  });
}

function createRoleRoutes(routes: Hono, service: IamService): void {
  routes.get('/roles', async (context) => context.json({ roles: await service.listRoles() }));
  routes.post('/roles', validate('json', createRoleSchema), async (context) =>
    context.json({ role: await service.createRole(context.req.valid('json')) }, 201),
  );
  routes.get('/roles/:name', async (context) =>
    context.json({ role: await service.getRole(context.req.param('name')) }),
  );
  routes.patch('/roles/:name', validate('json', updateRoleSchema), async (context) => {
    await service.updateRole(context.req.param('name'), context.req.valid('json'));
    return context.body(null, 204);
  });
  routes.put('/roles/:name/trust-policy', validate('json', documentSchema), async (context) => {
    await service.updateTrustPolicy(context.req.param('name'), context.req.valid('json').document);
    return context.body(null, 204);
  });
  routes.put('/roles/:name/tags', validate('json', tagsBodySchema), async (context) => {
    await service.setRoleTags(context.req.param('name'), context.req.valid('json').tags);
    return context.body(null, 204);
  });
  routes.delete('/roles/:name', async (context) => {
    await service.deleteRole(context.req.param('name'));
    return context.body(null, 204);
  });
  addPrincipalPolicyRoutes(routes, '/roles', 'role', service);
}

function createPolicyRoutes(routes: Hono, service: IamService): void {
  routes.get('/policies', async (context) =>
    context.json({ policies: await service.listPolicies() }),
  );
  routes.post('/policies', validate('json', createPolicySchema), async (context) =>
    context.json({ policy: await service.createPolicy(context.req.valid('json')) }, 201),
  );
  routes.get('/policies/:arn', async (context) =>
    context.json({ policy: await service.getPolicy(context.req.param('arn')) }),
  );
  routes.delete('/policies/:arn', async (context) => {
    await service.deletePolicy(context.req.param('arn'));
    return context.body(null, 204);
  });
  routes.put('/policies/:arn/tags', validate('json', tagsBodySchema), async (context) => {
    await service.setPolicyTags(context.req.param('arn'), context.req.valid('json').tags);
    return context.body(null, 204);
  });
  routes.get('/policies/:arn/entities', async (context) =>
    context.json({ entities: await service.listPolicyEntities(context.req.param('arn')) }),
  );
  routes.get('/policies/:arn/versions', async (context) =>
    context.json({ versions: await service.listPolicyVersions(context.req.param('arn')) }),
  );
  routes.post(
    '/policies/:arn/versions',
    validate('json', createPolicyVersionSchema),
    async (context) => {
      const { document, setAsDefault } = context.req.valid('json');
      const version = await service.createPolicyVersion(
        context.req.param('arn'),
        document,
        setAsDefault,
      );
      return context.json({ version }, 201);
    },
  );
  routes.get('/policies/:arn/versions/:versionId', async (context) =>
    context.json({
      version: await service.getPolicyVersion(
        context.req.param('arn'),
        context.req.param('versionId'),
      ),
    }),
  );
  routes.delete('/policies/:arn/versions/:versionId', async (context) => {
    await service.deletePolicyVersion(context.req.param('arn'), context.req.param('versionId'));
    return context.body(null, 204);
  });
  routes.put(
    '/policies/:arn/default-version',
    validate('json', defaultVersionSchema),
    async (context) => {
      await service.setDefaultPolicyVersion(
        context.req.param('arn'),
        context.req.valid('json').versionId,
      );
      return context.body(null, 204);
    },
  );
}

function createUserRoutes(routes: Hono, service: IamService): void {
  routes.get('/users', async (context) => context.json({ users: await service.listUsers() }));
  routes.post('/users', validate('json', createUserSchema), async (context) =>
    context.json({ user: await service.createUser(context.req.valid('json')) }, 201),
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
  routes.get('/users/:name/access-keys', async (context) =>
    context.json({ accessKeys: await service.listAccessKeys(context.req.param('name')) }),
  );
  routes.post(
    '/users/:name/access-keys',
    validate('json', createAccessKeySchema),
    async (context) => {
      const accessKey = await service.createAccessKey(
        context.req.param('name'),
        context.req.valid('json').description,
      );
      return context.json({ accessKey }, 201);
    },
  );
  routes.patch(
    '/users/:name/access-keys/:accessKeyId',
    validate('json', updateAccessKeySchema),
    async (context) => {
      await service.updateAccessKeyStatus(
        context.req.param('name'),
        context.req.param('accessKeyId'),
        context.req.valid('json').status,
      );
      return context.body(null, 204);
    },
  );
  routes.delete('/users/:name/access-keys/:accessKeyId', async (context) => {
    await service.deleteAccessKey(context.req.param('name'), context.req.param('accessKeyId'));
    return context.body(null, 204);
  });
  addPrincipalPolicyRoutes(routes, '/users', 'user', service);
}

function createGroupRoutes(routes: Hono, service: IamService): void {
  routes.get('/groups', async (context) => context.json({ groups: await service.listGroups() }));
  routes.post('/groups', validate('json', createGroupSchema), async (context) =>
    context.json({ group: await service.createGroup(context.req.valid('json')) }, 201),
  );
  routes.get('/groups/:name', async (context) =>
    context.json({ group: await service.getGroup(context.req.param('name')) }),
  );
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
}

export function createIamRoutes(service: IamService): Hono {
  const routes = new Hono();
  routes.get('/summary', async (context) =>
    context.json({ summary: await service.getAccountSummary() }),
  );
  createRoleRoutes(routes, service);
  createPolicyRoutes(routes, service);
  createUserRoutes(routes, service);
  createGroupRoutes(routes, service);
  return routes;
}
