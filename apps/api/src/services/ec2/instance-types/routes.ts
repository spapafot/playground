import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createInstanceTypesService } from './instance-types-service.js';

/** A field that is left out has no limit on that side. */
function rangeSchema(limit: z.ZodNumber) {
  return z
    .object({ min: limit.optional(), max: limit.optional() })
    .refine(({ min = 0, max = Number.POSITIVE_INFINITY }) => min <= max, {
      message: 'The minimum is above the maximum',
    });
}

/** The emulator reads vCPUs and memory in MiB as 32-bit numbers. */
const MAX_VCPUS = 2_147_483_647;
const MAX_MEMORY_GIB = 2_097_151;

const amount = z.number().min(0);
const searchSchema = z.object({
  architecture: z.enum(['i386', 'x86_64', 'arm64', 'x86_64_mac', 'arm64_mac']).optional(),
  cpuManufacturer: z.enum(['amazon-web-services', 'amd', 'apple', 'intel']).optional(),
  vcpus: rangeSchema(z.number().int().min(0).max(MAX_VCPUS)).optional(),
  memoryGiB: rangeSchema(amount.max(MAX_MEMORY_GIB)).optional(),
  storageGb: rangeSchema(amount).optional(),
  networkGbps: rangeSchema(amount).optional(),
});

export function createInstanceTypesRoutes(clients: Ec2Context) {
  const service = createInstanceTypesService(clients.ec2);
  return (
    new Hono()
      // The full list is about 2 MB of JSON and compresses to a small fraction of that
      .get('/', compress(), async (context) => context.json(await service.listInstanceTypes()))
      .post('/search', validate('json', searchSchema), async (context) =>
        context.json({
          instanceTypes: await service.findInstanceTypes(context.req.valid('json')),
        }),
      )
  );
}
