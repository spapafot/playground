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
} from '../volumes/ebs-schemas.js';
import { createSnapshotSettingsRoutes } from './snapshot-settings-routes.js';
import {
  BOOT_MODES,
  IMAGE_ARCHITECTURES,
  SNAPSHOT_SCOPES,
  createSnapshotsService,
} from './snapshots-service.js';

// The console's limit for snapshot descriptions
const MAX_DESCRIPTION_LENGTH = 255;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

// RegisterImage's rule for AMI names
const IMAGE_NAME_PATTERN = /^[a-zA-Z0-9()[\] ./\-'@_]{3,128}$/;
const MAX_DEVICE_NAME_LENGTH = 64;

const snapshotParam = z.object({ snapshotId: snapshotIdSchema });

const scopeQuery = z.object({ scope: z.enum(SNAPSHOT_SCOPES).default('self') });

const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH).optional();

const createSnapshotSchema = z.discriminatedUnion('resourceType', [
  z.object({
    resourceType: z.literal('volume'),
    volumeId: volumeIdSchema,
    description: descriptionSchema,
    tags: createTagsSchema,
  }),
  z.object({
    resourceType: z.literal('instance'),
    instanceId: instanceIdSchema,
    excludeRootVolume: z.boolean().optional(),
    copyTagsFromSource: z.boolean().optional(),
    description: descriptionSchema,
    tags: createTagsSchema,
  }),
]);

const copySnapshotSchema = z.object({
  description: descriptionSchema,
  encrypted: z.boolean().optional(),
  tags: createTagsSchema,
});

const createImageSchema = z.object({
  name: z.string().regex(IMAGE_NAME_PATTERN, 'Expected an AMI name of 3 to 128 characters'),
  description: descriptionSchema,
  architecture: z.enum(IMAGE_ARCHITECTURES),
  rootDeviceName: z.string().trim().min(1).max(MAX_DEVICE_NAME_LENGTH),
  bootMode: z.enum(BOOT_MODES).optional(),
  volumeType: z.enum(VOLUME_TYPES),
  sizeGiB: sizeSchema,
  iops: iopsSchema.optional(),
  throughput: throughputSchema.optional(),
  deleteOnTermination: z.boolean(),
  tags: createTagsSchema,
});

/** Mounted at /api/ec2/snapshots. */
export function createSnapshotsRoutes(clients: Ec2Context) {
  const service = createSnapshotsService(clients.ec2);
  return new Hono()
    .route('/', createSnapshotSettingsRoutes(clients))
    .get('/', validate('query', scopeQuery), async (context) =>
      context.json({ snapshots: await service.listSnapshots(context.req.valid('query').scope) }),
    )
    .post('/', validate('json', createSnapshotSchema), async (context) =>
      context.json(
        { snapshots: await service.createSnapshots(context.req.valid('json')) },
        HTTP_CREATED,
      ),
    )
    .get('/:snapshotId', validate('param', snapshotParam), async (context) =>
      context.json({
        snapshot: await service.getSnapshot(context.req.valid('param').snapshotId),
      }),
    )
    .delete('/:snapshotId', validate('param', snapshotParam), async (context) => {
      await service.deleteSnapshot(context.req.valid('param').snapshotId);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .post(
      '/:snapshotId/copy',
      validate('param', snapshotParam),
      validate('json', copySnapshotSchema),
      async (context) =>
        context.json(
          {
            snapshotId: await service.copySnapshot(
              context.req.valid('param').snapshotId,
              context.req.valid('json'),
            ),
          },
          HTTP_CREATED,
        ),
    )
    .post(
      '/:snapshotId/image',
      validate('param', snapshotParam),
      validate('json', createImageSchema),
      async (context) =>
        context.json(
          {
            imageId: await service.createImage(
              context.req.valid('param').snapshotId,
              context.req.valid('json'),
            ),
          },
          HTTP_CREATED,
        ),
    );
}
