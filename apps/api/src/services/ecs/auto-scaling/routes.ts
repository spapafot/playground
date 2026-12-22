import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { EcsContext } from '../ecs-context.js';

import { autoScalingSchema } from './auto-scaling-schema.js';
import { getAutoScaling, removeAutoScaling, setAutoScaling } from './auto-scaling-service.js';

const AUTO_SCALING_PATH = '/clusters/:cluster/services/:service/auto-scaling';

/** Service auto scaling; null while the service has none. */
export function createAutoScalingRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get(AUTO_SCALING_PATH, async (c) =>
    c.json({
      autoScaling: await getAutoScaling(context, c.req.param('cluster'), c.req.param('service')),
    }),
  );

  routes.put(AUTO_SCALING_PATH, validate('json', autoScalingSchema), async (c) => {
    const { cluster, service } = c.req.param();
    await setAutoScaling(context, cluster, service, c.req.valid('json'));
    return c.json({ autoScaling: await getAutoScaling(context, cluster, service) });
  });

  routes.delete(AUTO_SCALING_PATH, async (c) => {
    await removeAutoScaling(context, c.req.param('cluster'), c.req.param('service'));
    return c.body(null, 204);
  });

  return routes;
}
