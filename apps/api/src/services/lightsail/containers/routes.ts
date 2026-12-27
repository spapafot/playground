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
  attachCertificateSchema,
  createContainerServiceSchema,
  createDeploymentSchema,
  detachCertificateSchema,
  domainAssignmentSchema,
  updateContainerServiceSchema,
} from './containers-schemas.js';
import {
  addServiceDomain,
  attachServiceCertificate,
  detachServiceCertificate,
  removeServiceDomain,
} from './custom-domains-service.js';

/**
 * Container services, their deployments and custom domains. Logs, images and metrics are left out
 * (docs/screens/lightsail-containers.md).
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
    .post(
      '/container-services/:name/certificates',
      validate('json', attachCertificateSchema),
      async (c) => {
        const { certificateName } = c.req.valid('json');
        await attachServiceCertificate(context, c.req.param('name'), certificateName);
        return c.body(null, 204);
      },
    )
    .post(
      '/container-services/:name/certificates/:certificateName/detach',
      validate('json', detachCertificateSchema),
      async (c) => {
        const { name, certificateName } = c.req.param();
        await detachServiceCertificate(context, name, certificateName, c.req.valid('json').loaded);
        return c.body(null, 204);
      },
    )
    .post(
      '/container-services/:name/domains',
      validate('json', domainAssignmentSchema),
      async (c) => {
        await addServiceDomain(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete(
      '/container-services/:name/certificates/:certificateName/domains/:domainName',
      async (c) => {
        const { name, ...assignment } = c.req.param();
        await removeServiceDomain(context, name, assignment);
        return c.body(null, 204);
      },
    )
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
