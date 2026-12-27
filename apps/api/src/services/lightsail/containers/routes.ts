import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  createContainerService,
  createDeployment,
  deleteContainerService,
  getContainerService,
  listContainerServices,
  listDeployments,
  updateContainerService,
} from './container-services-service.js';
import {
  createContainerServiceSchema,
  createDeploymentSchema,
  updateContainerServiceSchema,
} from './containers-schemas.js';

/**
 * Container services and their deployments. Logs, images, metrics and custom domains are left
 * out (docs/screens/lightsail-containers.md).
 */
export function createContainersRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/container-services', async (c) =>
      c.json({ containerServices: await listContainerServices(context) }),
    )
    .post('/container-services', validate('json', createContainerServiceSchema), async (c) =>
      c.json({ containerService: await createContainerService(context, c.req.valid('json')) }, 201),
    )
    .get('/container-services/:name', async (c) =>
      c.json({ containerService: await getContainerService(context, c.req.param('name')) }),
    )
    .patch(
      '/container-services/:name',
      validate('json', updateContainerServiceSchema),
      async (c) => {
        await updateContainerService(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete('/container-services/:name', async (c) => {
      await deleteContainerService(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .get('/container-services/:name/deployments', async (c) =>
      c.json({ deployments: await listDeployments(context, c.req.param('name')) }),
    )
    .post(
      '/container-services/:name/deployments',
      validate('json', createDeploymentSchema),
      async (c) => {
        const containerService = await createDeployment(
          context,
          c.req.param('name'),
          c.req.valid('json'),
        );
        return c.json({ containerService }, 201);
      },
    );
}
