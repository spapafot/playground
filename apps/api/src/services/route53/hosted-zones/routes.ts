import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { HostedZonesService } from './hosted-zones-service.js';

const NO_CONTENT = 204;
const CREATED = 201;
const MAX_NAME_LENGTH = 1024;
const MAX_DESCRIPTION_LENGTH = 256;

const tagMapSchema = z.record(z.string().min(1).max(128), z.string().max(256));
const descriptionSchema = z
  .string()
  .max(MAX_DESCRIPTION_LENGTH)
  .transform((description) => description || null)
  .nullable();
const vpcsSchema = z.array(z.object({ vpcId: z.string().min(1), region: z.string().min(1) }));

const createSchema = z
  .object({
    name: z.string().min(1).max(MAX_NAME_LENGTH),
    description: descriptionSchema.default(null),
    isPrivate: z.boolean(),
    tier: z.enum(['STANDARD', 'ADVANCED']).default('STANDARD'),
    isPublicDnsFallbackEnabled: z.boolean().default(false),
    vpcs: vpcsSchema.default([]),
    tags: tagMapSchema.default({}),
  })
  .refine((input) => !input.isPrivate || input.vpcs.length > 0, {
    path: ['vpcs'],
    message: 'A private hosted zone needs at least one VPC.',
  });

const settingsSchema = z.object({
  description: descriptionSchema,
  tags: tagMapSchema,
  isPublicDnsFallbackEnabled: z.boolean().optional(),
  vpcs: vpcsSchema.optional(),
});
const updateSchema = settingsSchema.extend({ loaded: settingsSchema });

export function createHostedZoneRoutes(service: HostedZonesService) {
  return new Hono()
    .get('/hosted-zones', async (context) =>
      context.json({ hostedZones: await service.listHostedZones() }),
    )
    .post('/hosted-zones', validate('json', createSchema), async (context) =>
      context.json(
        { hostedZone: await service.createHostedZone(context.req.valid('json')) },
        CREATED,
      ),
    )
    .get('/hosted-zones/:hostedZoneId', async (context) =>
      context.json({ hostedZone: await service.getHostedZone(context.req.param('hostedZoneId')) }),
    )
    .put('/hosted-zones/:hostedZoneId', validate('json', updateSchema), async (context) => {
      await service.updateHostedZone(context.req.param('hostedZoneId'), context.req.valid('json'));
      return context.body(null, NO_CONTENT);
    })
    .delete('/hosted-zones/:hostedZoneId', async (context) => {
      await service.deleteHostedZone(context.req.param('hostedZoneId'));
      return context.body(null, NO_CONTENT);
    });
}
