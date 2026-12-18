import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { qualifierQuerySchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { listApiOptions } from './api-gateway-routes.js';
import {
  createPushTrigger,
  createPushTriggerSchema,
  listPushTriggers,
  removePushTrigger,
} from './push-triggers-service.js';

/** Triggers of services that invoke the function themselves; see triggers/ for the polled ones. */
export function createPushTriggersRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  // ?qualifier=<version or alias> works with the triggers of a version or an alias
  routes.get('/functions/:name/push-triggers', validate('query', qualifierQuerySchema), async (c) =>
    c.json({
      pushTriggers: await listPushTriggers(
        context,
        c.req.param('name'),
        c.req.valid('query').qualifier,
      ),
    }),
  );

  routes.post(
    '/functions/:name/push-triggers',
    validate('query', qualifierQuerySchema),
    validate('json', createPushTriggerSchema),
    async (c) => {
      const { qualifier } = c.req.valid('query');
      await createPushTrigger(context, c.req.param('name'), c.req.valid('json'), qualifier);
      return c.body(null, 204);
    },
  );

  routes.delete(
    '/functions/:name/push-triggers/:triggerId',
    validate('query', qualifierQuerySchema),
    async (c) => {
      const { qualifier } = c.req.valid('query');
      await removePushTrigger(context, c.req.param('name'), c.req.param('triggerId'), qualifier);
      return c.body(null, 204);
    },
  );

  /** The APIs that Add trigger can connect, with their stages. */
  routes.get('/apis', async (c) => c.json({ apis: await listApiOptions(context) }));

  return routes;
}
