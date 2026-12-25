import type { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import {
  MAX_POLICY_NAME_LENGTH,
  ENTITY_NAME_PATTERN,
  ENTITY_NAME_MESSAGE,
  documentSchema,
  policyArnsBodySchema,
} from './iam-schemas.js';
import type { PrincipalKind } from './iam-mappers.js';
import type { IamService } from './iam-service.js';

const putInlinePolicySchema = documentSchema.extend({
  /** Null when the user makes a new policy, which then never replaces one of the same name. */
  loaded: z.null().optional(),
});

/** Policy routes shared by roles, users and groups, mounted under /<plural>/:name. */
export function addPrincipalPolicyRoutes(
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
    validate('json', putInlinePolicySchema),
    async (context) => {
      const policyName = context.req.param('policyName');
      if (!ENTITY_NAME_PATTERN.test(policyName) || policyName.length > MAX_POLICY_NAME_LENGTH) {
        return context.json(
          { error: { code: 'VALIDATION_ERROR', message: `policyName: ${ENTITY_NAME_MESSAGE}` } },
          400,
        );
      }
      const { document, loaded } = context.req.valid('json');
      const name = context.req.param('name');
      await service.putInlinePolicy(kind, name, policyName, document, loaded);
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
