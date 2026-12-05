import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createTagsSchema, instanceIdSchema, volumeIdSchema } from './ebs-schemas.js';
import { VOLUME_TYPES, createVolumesService } from './volumes-service.js';

// The widest EBS limits over all types; the form checks the limits of the chosen type
const MIN_SIZE_GIB = 1;
const MAX_SIZE_GIB = 65_536;
const MIN_IOPS = 100;
const MAX_IOPS = 256_000;
const MIN_THROUGHPUT = 125;
const MAX_THROUGHPUT = 2000;
const MAX_DEVICE_NAME_LENGTH = 64;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const volumeParam = z.object({ volumeId: volumeIdSchema });

const sizeSchema = z.number().int().min(MIN_SIZE_GIB).max(MAX_SIZE_GIB);
const iopsSchema = z.number().int().min(MIN_IOPS).max(MAX_IOPS);
const throughputSchema = z.number().int().min(MIN_THROUGHPUT).max(MAX_THROUGHPUT);

const createVolumeSchema = z.object({
  volumeType: z.enum(VOLUME_TYPES),
  sizeGiB: sizeSchema,
  iops: iopsSchema.optional(),
  throughput: throughputSchema.optional(),
  availabilityZone: z.string().min(1),
  encrypted: z.boolean().optional(),
  multiAttachEnabled: z.boolean().optional(),
  tags: createTagsSchema,
});

const modifyVolumeSchema = z
  .object({
    volumeType: z.enum(VOLUME_TYPES).optional(),
    sizeGiB: sizeSchema.optional(),
    iops: iopsSchema.optional(),
    throughput: throughputSchema.optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Change at least one of volumeType, sizeGiB, iops and throughput',
  });

const attachSchema = z.object({
  instanceId: instanceIdSchema,
  device: z.string().trim().min(1).max(MAX_DEVICE_NAME_LENGTH),
});

const detachSchema = z.object({
  instanceId: instanceIdSchema.optional(),
  force: z.boolean().optional(),
});

const instanceOptionsQuery = z.object({ availabilityZone: z.string().min(1).optional() });

/** Mounted at /api/ec2/volumes. */
export function createVolumesRoutes(clients: Ec2Context) {
  const service = createVolumesService(clients.ec2);
  return (
    new Hono()
      .get('/', async (context) => context.json({ volumes: await service.listVolumes() }))
      .post('/', validate('json', createVolumeSchema), async (context) =>
        context.json(
          { volume: await service.createVolume(context.req.valid('json')) },
          HTTP_CREATED,
        ),
      )
      // The attach form and the instance branch of Create snapshot pick an instance from here
      .get('/instance-options', validate('query', instanceOptionsQuery), async (context) =>
        context.json({
          instances: await service.listInstanceOptions(context.req.valid('query').availabilityZone),
        }),
      )
      .get('/:volumeId', validate('param', volumeParam), async (context) =>
        context.json({ volume: await service.getVolume(context.req.valid('param').volumeId) }),
      )
      .patch(
        '/:volumeId',
        validate('param', volumeParam),
        validate('json', modifyVolumeSchema),
        async (context) =>
          context.json({
            modification: await service.modifyVolume(
              context.req.valid('param').volumeId,
              context.req.valid('json'),
            ),
          }),
      )
      .delete('/:volumeId', validate('param', volumeParam), async (context) => {
        await service.deleteVolume(context.req.valid('param').volumeId);
        return context.body(null, HTTP_NO_CONTENT);
      })
      .get('/:volumeId/modifications', validate('param', volumeParam), async (context) =>
        context.json({
          modifications: await service.listModifications(context.req.valid('param').volumeId),
        }),
      )
      .post(
        '/:volumeId/attach',
        validate('param', volumeParam),
        validate('json', attachSchema),
        async (context) => {
          const { instanceId, device } = context.req.valid('json');
          await service.attachVolume(context.req.valid('param').volumeId, instanceId, device);
          return context.body(null, HTTP_NO_CONTENT);
        },
      )
      .post(
        '/:volumeId/detach',
        validate('param', volumeParam),
        validate('json', detachSchema),
        async (context) => {
          await service.detachVolume(
            context.req.valid('param').volumeId,
            context.req.valid('json'),
          );
          return context.body(null, HTTP_NO_CONTENT);
        },
      )
  );
}
