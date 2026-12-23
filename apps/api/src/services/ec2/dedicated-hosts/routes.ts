import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createDedicatedHostsService } from './dedicated-hosts-service.js';

/** Far above any quota of an account, low enough to catch a typing mistake. */
const MAX_HOSTS = 100;

const hostParam = z.object({
  hostId: z.string().regex(/^h-[0-9a-f]+$/, 'Expected a Dedicated Host ID such as h-0abc'),
});
const instanceTypeSchema = z
  .string()
  .regex(/^[a-z0-9-]+\.[a-z0-9-]+$/, 'Expected an instance type such as m5.large');
const instanceFamilySchema = z
  .string()
  .regex(/^[a-z0-9-]+$/, 'Expected an instance family such as m5');

const settingsShape = {
  availabilityZone: z.string().min(1),
  quantity: z.number().int().min(1).max(MAX_HOSTS),
  autoPlacement: z.boolean(),
  hostRecovery: z.boolean(),
  hostMaintenance: z.boolean(),
  amdSevSnp: z.boolean(),
  tags: tagListSchema,
};
/** Strict, so a request that names both a type and a family is refused. */
const allocateSchema = z.union([
  z.object({ instanceType: instanceTypeSchema, ...settingsShape }).strict(),
  z.object({ instanceFamily: instanceFamilySchema, ...settingsShape }).strict(),
]);

const modifySchema = z
  .object({
    autoPlacement: z.boolean().optional(),
    hostRecovery: z.boolean().optional(),
    hostMaintenance: z.boolean().optional(),
    instanceType: instanceTypeSchema.optional(),
    instanceFamily: instanceFamilySchema.optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Send at least one change',
  })
  .refine((input) => !(input.instanceType && input.instanceFamily), {
    message: 'Choose an instance type or an instance family, not both',
    path: ['instanceFamily'],
  });

export function createDedicatedHostsRoutes(clients: Ec2Context) {
  const service = createDedicatedHostsService(clients.ec2);
  return new Hono()
    .get('/', async (context) => context.json({ dedicatedHosts: await service.listHosts() }))
    .post('/', validate('json', allocateSchema), async (context) =>
      context.json({ hostIds: await service.allocateHosts(context.req.valid('json')) }, 201),
    )
    .get('/:hostId', validate('param', hostParam), async (context) =>
      context.json({ dedicatedHost: await service.getHost(context.req.valid('param').hostId) }),
    )
    .patch(
      '/:hostId',
      validate('param', hostParam),
      validate('json', modifySchema),
      async (context) => {
        await service.modifyHost(context.req.valid('param').hostId, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete('/:hostId', validate('param', hostParam), async (context) => {
      await service.releaseHost(context.req.valid('param').hostId);
      return context.body(null, 204);
    });
}
