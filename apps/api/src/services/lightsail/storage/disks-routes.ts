import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  deleteAddOnsQuerySchema,
  resourceNameSchema,
  tagsInputSchema,
} from '../lightsail-schemas.js';
import {
  createDiskSnapshot,
  deleteDiskSnapshot,
  getDiskSnapshot,
  listDiskSnapshots,
} from './disk-snapshots-service.js';
import {
  attachDisk,
  createDisk,
  createDiskFromSnapshot,
  deleteDisk,
  detachDisk,
  getDisk,
  listDisks,
} from './disks-service.js';

// Lightsail's device names for additional disks: /dev/xvdb to /dev/xvdp
const DISK_PATH_PATTERN = /^\/dev\/xvd[b-p]$/;
const ZONE_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d+[a-z]$/;
export const MIN_DISK_SIZE_GB = 8;
export const MAX_DISK_SIZE_GB = 16_384;

const attachDiskSchema = z.object({
  instanceName: resourceNameSchema,
  diskPath: z.string().regex(DISK_PATH_PATTERN, 'Use a device path from /dev/xvdb to /dev/xvdp'),
});

/**
 * A new empty disk, or (with diskSnapshotName) a copy of a disk snapshot at least as large as the
 * snapshot. The zone must be in the emulator's one Region: it otherwise creates the disk in
 * whatever Region the zone names.
 */
function createDiskSchema(region: string) {
  return z.object({
    diskName: resourceNameSchema,
    availabilityZone: z
      .string()
      .regex(ZONE_PATTERN, 'Not an Availability Zone name')
      .refine((zone) => zone.startsWith(region), { message: `Choose a zone of ${region}` }),
    sizeInGb: z.number().int().min(MIN_DISK_SIZE_GB).max(MAX_DISK_SIZE_GB),
    diskSnapshotName: resourceNameSchema.optional(),
    tags: tagsInputSchema.default([]),
  });
}

const createSnapshotSchema = z.object({
  snapshotName: resourceNameSchema,
  tags: tagsInputSchema.default([]),
});

/** Block storage disks and their snapshots (the Snapshots area reuses the snapshot routes). */
export function createDisksRoutes(context: LightsailContext): Hono {
  const routes = new Hono();

  routes.get('/disks', async (c) => c.json({ disks: await listDisks(context) }));

  routes.post('/disks', validate('json', createDiskSchema(context.region)), async (c) => {
    const { diskSnapshotName, ...input } = c.req.valid('json');
    const disk =
      diskSnapshotName === undefined
        ? await createDisk(context, input)
        : await createDiskFromSnapshot(context, { ...input, diskSnapshotName });
    return c.json({ disk }, 201);
  });

  routes.get('/disks/:name', async (c) =>
    c.json({ disk: await getDisk(context, c.req.param('name')) }),
  );

  routes.delete('/disks/:name', validate('query', deleteAddOnsQuerySchema), async (c) => {
    await deleteDisk(context, c.req.param('name'), c.req.valid('query').forceDeleteAddOns);
    return c.body(null, 204);
  });

  routes.post('/disks/:name/attach', validate('json', attachDiskSchema), async (c) => {
    const { instanceName, diskPath } = c.req.valid('json');
    await attachDisk(context, c.req.param('name'), instanceName, diskPath);
    return c.body(null, 204);
  });

  routes.post('/disks/:name/detach', async (c) => {
    await detachDisk(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.post('/disks/:name/snapshots', validate('json', createSnapshotSchema), async (c) => {
    const { snapshotName, tags } = c.req.valid('json');
    const snapshot = await createDiskSnapshot(context, {
      diskName: c.req.param('name'),
      snapshotName,
      tags,
    });
    return c.json({ snapshot }, 201);
  });

  routes.get('/disk-snapshots', async (c) =>
    c.json({ snapshots: await listDiskSnapshots(context) }),
  );

  routes.get('/disk-snapshots/:name', async (c) =>
    c.json({ snapshot: await getDiskSnapshot(context, c.req.param('name')) }),
  );

  routes.delete('/disk-snapshots/:name', async (c) => {
    await deleteDiskSnapshot(context, c.req.param('name'));
    return c.body(null, 204);
  });

  return routes;
}
