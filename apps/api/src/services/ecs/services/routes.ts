import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  computeSchema,
  ecsNameSchema,
  networkInputSchema,
  tagMapSchema,
  tagsBodySchema,
} from '../ecs-common.js';
import { autoScalingSchema } from '../auto-scaling/auto-scaling-schema.js';
import type { EcsContext } from '../ecs-context.js';
import { gracePeriodSchema, loadBalancingSchema } from '../load-balancing/load-balancing-schema.js';
import { serviceConnectSchema } from '../service-connect/service-connect-schema.js';
import { serviceDiscoverySchema } from '../service-discovery/service-discovery-schema.js';
import {
  createService,
  deleteService,
  getService,
  listServices,
  setServiceTags,
  updateService,
} from './services-service.js';

const MAX_DESIRED_COUNT = 10_000;
const MAX_PERCENT = 1000;
const MAX_TASK_DEFINITION_LENGTH = 512;

const taskDefinitionSchema = z.string().trim().min(1).max(MAX_TASK_DEFINITION_LENGTH);
const desiredCountSchema = z.number().int().min(0).max(MAX_DESIRED_COUNT);

const deploymentSchema = z
  .object({
    minimumHealthyPercent: z.number().int().min(0).max(MAX_PERCENT),
    maximumPercent: z.number().int().min(0).max(MAX_PERCENT),
    circuitBreaker: z.object({ enable: z.boolean(), rollback: z.boolean() }),
  })
  .refine((deployment) => deployment.maximumPercent >= deployment.minimumHealthyPercent, {
    message: 'The maximum percent must be at least the minimum healthy percent',
  });

const createServiceSchema = computeSchema.extend({
  serviceName: ecsNameSchema,
  taskDefinition: taskDefinitionSchema,
  desiredCount: desiredCountSchema,
  deployment: deploymentSchema,
  network: networkInputSchema.optional(),
  loadBalancing: loadBalancingSchema.optional(),
  serviceConnect: serviceConnectSchema.optional(),
  serviceDiscovery: serviceDiscoverySchema.optional(),
  autoScaling: autoScalingSchema.optional(),
  tags: tagMapSchema.default({}),
});

const updateServiceSchema = z.object({
  desiredCount: desiredCountSchema.optional(),
  taskDefinition: taskDefinitionSchema.optional(),
  forceNewDeployment: z.boolean().optional(),
  deployment: deploymentSchema.optional(),
  network: networkInputSchema.optional(),
  loadBalancing: loadBalancingSchema.nullable().optional(),
  serviceConnect: serviceConnectSchema.nullable().optional(),
  serviceDiscovery: serviceDiscoverySchema.nullable().optional(),
  healthCheckGracePeriodSeconds: gracePeriodSchema.optional(),
});

const deleteQuerySchema = z.object({
  force: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const SERVICES_PATH = '/clusters/:cluster/services';
const SERVICE_PATH = `${SERVICES_PATH}/:service`;

/** Services inside a cluster (/clusters/:cluster/services). */
export function createServicesRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get(SERVICES_PATH, async (c) =>
    c.json({ services: await listServices(context, c.req.param('cluster')) }),
  );

  routes.post(SERVICES_PATH, validate('json', createServiceSchema), async (c) => {
    const service = await createService(context, c.req.param('cluster'), c.req.valid('json'));
    return c.json({ service }, 201);
  });

  routes.get(SERVICE_PATH, async (c) =>
    c.json({
      service: await getService(context, c.req.param('cluster'), c.req.param('service')),
    }),
  );

  routes.patch(SERVICE_PATH, validate('json', updateServiceSchema), async (c) => {
    const service = await updateService(
      context,
      c.req.param('cluster'),
      c.req.param('service'),
      c.req.valid('json'),
    );
    return c.json({ service });
  });

  routes.delete(SERVICE_PATH, validate('query', deleteQuerySchema), async (c) => {
    const { force } = c.req.valid('query');
    await deleteService(context, c.req.param('cluster'), c.req.param('service'), force);
    return c.body(null, 204);
  });

  routes.put(`${SERVICE_PATH}/tags`, validate('json', tagsBodySchema), async (c) => {
    await setServiceTags(
      context,
      c.req.param('cluster'),
      c.req.param('service'),
      c.req.valid('json').tags,
    );
    return c.body(null, 204);
  });

  return routes;
}
