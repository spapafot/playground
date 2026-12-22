import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  VOLUME_TYPES,
  createTagsSchema,
  instanceIdSchema,
  iopsSchema,
  sizeSchema,
  snapshotIdSchema,
  throughputSchema,
  volumeIdSchema,
} from './ebs-schemas.js';
import { createVolumesService } from './volumes-service.js';

const MAX_DEVICE_NAME_LENGTH = 64;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const volumeParam = z.object({ volumeId: volumeIdSchema });

const copyVolumeSchema = z.object({
  volumeType: z.enum(VOLUME_TYPES),
  sizeGiB: sizeSchema,
  iops: iopsSchema.optional(),
  throughput: throughputSchema.optional(),
  encrypted: z.boolean().optional(),
  multiAttachEnabled: z.boolean().optional(),
  tags: createTagsSchema,
});

const createVolumeSchema = copyVolumeSchema.extend({
  snapshotId: snapshotIdSchema.optional(),
  availabilityZone: z.string().min(1),
});

const autoEnableIoSchema = z.object({ autoEnableIo: z.boolean() });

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
      .post(
        '/:volumeId/copy',
        validate('param', volumeParam),
        validate('json', copyVolumeSchema),
        async (context) =>
          context.json(
            {
              volume: await service.copyVolume(
                context.req.valid('param').volumeId,
                context.req.valid('json'),
              ),
            },
            HTTP_CREATED,
          ),
      )
      .get('/:volumeId/auto-enable-io', validate('param', volumeParam), async (context) =>
        context.json({
          autoEnableIo: await service.getAutoEnableIo(context.req.valid('param').volumeId),
        }),
      )
      .put(
        '/:volumeId/auto-enable-io',
        validate('param', volumeParam),
        validate('json', autoEnableIoSchema),
        async (context) => {
          await service.setAutoEnableIo(
            context.req.valid('param').volumeId,
            context.req.valid('json').autoEnableIo,
          );
          return context.body(null, HTTP_NO_CONTENT);
        },
      )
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
