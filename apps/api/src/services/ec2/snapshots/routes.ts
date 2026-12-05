import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  SNAPSHOT_ID_PATTERN,
  createTagsSchema,
  instanceIdSchema,
  volumeIdSchema,
} from '../volumes/ebs-schemas.js';
import { SNAPSHOT_SCOPES, createSnapshotsService } from './snapshots-service.js';

// The console's limit for snapshot descriptions
const MAX_DESCRIPTION_LENGTH = 255;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const snapshotParam = z.object({
  snapshotId: z.string().regex(SNAPSHOT_ID_PATTERN, 'Expected a snapshot ID such as snap-0123abcd'),
});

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

/** Mounted at /api/ec2/snapshots. */
export function createSnapshotsRoutes(clients: Ec2Context) {
  const service = createSnapshotsService(clients.ec2);
  return new Hono()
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
    );
}
