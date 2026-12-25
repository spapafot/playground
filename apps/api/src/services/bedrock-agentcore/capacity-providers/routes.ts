import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createCapacityProvider,
  deleteCapacityProvider,
  getCapacityProvider,
  listAttachedAgentVersions,
  listCapacityProviders,
  OPERATING_SYSTEMS,
  updateCapacityProvider,
  VOLUME_TYPES,
} from './capacity-providers-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 4096;
const MAX_INSTANCE_TYPES = 30;
const MAX_NETWORK_IDS = 16;
const MAX_VOLUMES = 5;
const MAX_VOLUME_GIB = 65_536;
const MIN_LIFECYCLE_SECONDS = 60;
const MAX_LIFECYCLE_SECONDS = 1_209_600;
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const VOLUME_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;

/** The service refuses an empty description, also to remove one. */
const descriptionSchema = z.string().min(1).max(MAX_DESCRIPTION_LENGTH);
const networkIdsSchema = z.array(z.string().min(1)).min(1).max(MAX_NETWORK_IDS);
const gibSchema = z.number().int().min(1).max(MAX_VOLUME_GIB);
const lifecycleSecondsSchema = z
  .number()
  .int()
  .min(MIN_LIFECYCLE_SECONDS)
  .max(MAX_LIFECYCLE_SECONDS)
  .optional();

const volumeSchema = z.object({
  name: z
    .string()
    .regex(VOLUME_NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers, _ and -'),
  sizeGiB: gibSchema,
  volumeType: z.enum(VOLUME_TYPES).default('gp3'),
});

const createSchema = z.object({
  name: z.string().regex(NAME_PATTERN, 'Start with a letter; use up to 48 letters, numbers and _'),
  description: descriptionSchema.optional(),
  operatorRoleArn: z.string().regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN'),
  operatingSystem: z.enum(OPERATING_SYSTEMS),
  instanceTypes: z.array(z.string().min(1)).min(1).max(MAX_INSTANCE_TYPES),
  subnetIds: networkIdsSchema,
  securityGroupIds: networkIdsSchema,
  rootVolumeFreeSpaceGiB: gibSchema.optional(),
  volumes: z
    .array(volumeSchema)
    .max(MAX_VOLUMES)
    // The service takes two volumes of one name, but an agent mounts a volume by its name
    .refine((volumes) => new Set(volumes.map(({ name }) => name)).size === volumes.length, {
      message: 'Volume names must be unique',
    })
    .default([]),
  idleInstanceTimeoutSeconds: lifecycleSecondsSchema,
  maxLifetimeSeconds: lifecycleSecondsSchema,
  duplicateOf: z.string().min(1).optional(),
});

const updateSchema = z.object({
  description: descriptionSchema,
  loaded: z.object({ description: z.string().nullable() }).optional(),
});

/** Capacity providers, and the agent versions that run on one. */
export const createCapacityProviderRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/capacity-providers', async (c) =>
    c.json({ capacityProviders: await listCapacityProviders(context) }),
  );
  routes.post('/capacity-providers', validate('json', createSchema), async (c) => {
    const capacityProvider = await createCapacityProvider(context, c.req.valid('json'));
    return c.json({ capacityProvider }, HTTP_CREATED);
  });
  routes.get('/capacity-providers/:id', async (c) =>
    c.json({ capacityProvider: await getCapacityProvider(context, c.req.param('id')) }),
  );
  routes.patch('/capacity-providers/:id', validate('json', updateSchema), async (c) => {
    const { id } = c.req.param();
    const capacityProvider = await updateCapacityProvider(context, id, c.req.valid('json'));
    return c.json({ capacityProvider });
  });
  routes.delete('/capacity-providers/:id', async (c) => {
    await deleteCapacityProvider(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.get('/capacity-providers/:id/agent-versions', async (c) =>
    c.json({ agentVersions: await listAttachedAgentVersions(context, c.req.param('id')) }),
  );

  return routes;
};
