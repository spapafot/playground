import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { arnSchema, qualifierQuerySchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  addPermission,
  getPolicy,
  removePermission,
  replacePermission,
} from './permissions-service.js';

const MAX_STATEMENT_ID_LENGTH = 100;
// AddPermission's rule for statement IDs, in AWS and the emulator alike
const STATEMENT_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const PRINCIPAL_PATTERN = /^\S+$/;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const INVOKE_ACTION = 'lambda:InvokeFunction';

const permissionFieldsSchema = z.object({
  principal: z.string().min(1).regex(PRINCIPAL_PATTERN, 'A principal has no spaces'),
  action: z.literal(INVOKE_ACTION),
  sourceArn: arnSchema.optional(),
  sourceAccount: z.string().regex(ACCOUNT_ID_PATTERN, 'Enter a 12-digit account ID').optional(),
});

const addPermissionSchema = permissionFieldsSchema.extend({
  statementId: z
    .string()
    .min(1)
    .max(MAX_STATEMENT_ID_LENGTH)
    .regex(STATEMENT_ID_PATTERN, 'Statement IDs use letters, numbers, hyphens and underscores'),
});

/** The resource-based policy of a function (/functions/:name/policy). */
export function createPermissionsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/policy', validate('query', qualifierQuerySchema), async (c) => {
    const { qualifier } = c.req.valid('query');
    return c.json({ policy: await getPolicy(context, c.req.param('name'), qualifier) });
  });

  routes.post(
    '/functions/:name/policy/statements',
    validate('json', addPermissionSchema),
    async (c) => {
      const statement = await addPermission(context, c.req.param('name'), c.req.valid('json'));
      return c.json({ statement }, 201);
    },
  );

  routes.put(
    '/functions/:name/policy/statements/:sid',
    validate('json', permissionFieldsSchema),
    async (c) =>
      c.json({
        statement: await replacePermission(
          context,
          c.req.param('name'),
          c.req.param('sid'),
          c.req.valid('json'),
        ),
      }),
  );

  routes.delete('/functions/:name/policy/statements/:sid', async (c) => {
    await removePermission(context, c.req.param('name'), c.req.param('sid'));
    return c.body(null, 204);
  });

  return routes;
}
