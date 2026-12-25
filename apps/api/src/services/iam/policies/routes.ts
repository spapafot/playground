import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  MAX_POLICY_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  entityName,
  policyDocument,
  tagsSchema,
  iamPath,
  tagsBodySchema,
} from '../iam-schemas.js';
import type { IamService } from '../iam-service.js';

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
  /** The default version that the document was made from. */
  loaded: z.object({ defaultVersionId: z.string() }).optional(),
});

const defaultVersionSchema = z.object({ versionId: z.string().min(1) });

/** Which entities to list: those the policy is attached to, or those it bounds. */
const entitiesQuerySchema = z.object({
  usage: z.enum(['PermissionsPolicy', 'PermissionsBoundary']).default('PermissionsPolicy'),
});

export function createPolicyRoutes(service: IamService): Hono {
  const routes = new Hono();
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
    await service.setPolicyTags(context.req.param('arn'), context.req.valid('json'));
    return context.body(null, 204);
  });
  routes.get('/policies/:arn/entities', validate('query', entitiesQuerySchema), async (context) =>
    context.json({
      entities: await service.listPolicyEntities(
        context.req.param('arn'),
        context.req.valid('query').usage,
      ),
    }),
  );
  routes.get('/policies/:arn/versions', async (context) =>
    context.json({ versions: await service.listPolicyVersions(context.req.param('arn')) }),
  );
  routes.post(
    '/policies/:arn/versions',
    validate('json', createPolicyVersionSchema),
    async (context) => {
      const version = await service.createPolicyVersion(
        context.req.param('arn'),
        context.req.valid('json'),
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
  return routes;
}
