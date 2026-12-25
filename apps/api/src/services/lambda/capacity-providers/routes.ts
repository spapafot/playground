import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { roleChoiceSchema } from '../execution-role/new-role.js';
import { arnSchema, tagsSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  createCapacityProvider,
  deleteCapacityProvider,
  getCapacityProvider,
  listCapacityProviders,
  updateCapacityProvider,
} from './capacity-providers-service.js';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,140}$/;
const INSTANCE_TYPE_PATTERN = /^[a-z0-9*][a-z0-9.*-]+$/;
const MAX_SUBNETS = 16;
const MAX_SECURITY_GROUPS = 5;
const MIN_VCPUS = 2;
const MAX_VCPUS = 15_000;
const MAX_PERCENT = 100;

const instanceTypesSchema = z.array(z.string().regex(INSTANCE_TYPE_PATTERN)).default([]);
const scalingSchema = z.object({
  maxVCpuCount: z.number().int().min(MIN_VCPUS).max(MAX_VCPUS).optional(),
  targetCpuUtilization: z.number().min(1).max(MAX_PERCENT).nullable().default(null),
});
/** What is left out stays as it is. */
const updateSchema = z.object({
  maxVCpuCount: z.number().int().min(MIN_VCPUS).max(MAX_VCPUS).nullable().optional(),
  targetCpuUtilization: z.number().min(1).max(MAX_PERCENT).nullable().optional(),
});
const createSchema = scalingSchema
  .extend({
    name: z.string().regex(NAME_PATTERN, 'Names use letters, numbers, hyphens and underscores'),
    subnetIds: z.array(z.string().startsWith('subnet-')).min(1).max(MAX_SUBNETS),
    securityGroupIds: z.array(z.string().startsWith('sg-')).min(1).max(MAX_SECURITY_GROUPS),
    operatorRole: roleChoiceSchema,
    architecture: z.enum(['x86_64', 'arm64']).default('x86_64'),
    allowedInstanceTypes: instanceTypesSchema,
    excludedInstanceTypes: instanceTypesSchema,
    kmsKeyArn: arnSchema.optional(),
    tags: tagsSchema.default({}),
  })
  .refine(
    (input) => input.allowedInstanceTypes.length === 0 || input.excludedInstanceTypes.length === 0,
    { message: 'Instance types are either allowed or excluded' },
  );

/** EC2 capacity providers (/capacity-providers). */
export function createCapacityProvidersRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/capacity-providers', async (c) =>
    c.json({ capacityProviders: await listCapacityProviders(context) }),
  );

  routes.post('/capacity-providers', validate('json', createSchema), async (c) =>
    c.json({ capacityProvider: await createCapacityProvider(context, c.req.valid('json')) }, 201),
  );

  routes.get('/capacity-providers/:name', async (c) =>
    c.json({ capacityProvider: await getCapacityProvider(context, c.req.param('name')) }),
  );

  routes.patch('/capacity-providers/:name', validate('json', updateSchema), async (c) =>
    c.json({
      capacityProvider: await updateCapacityProvider(
        context,
        c.req.param('name'),
        c.req.valid('json'),
      ),
    }),
  );

  routes.delete('/capacity-providers/:name', async (c) => {
    await deleteCapacityProvider(context, c.req.param('name'));
    return c.body(null, 204);
  });

  return routes;
}
