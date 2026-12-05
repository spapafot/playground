import { Hono } from 'hono';
import type { LightsailContext } from '../lightsail-context.js';
import { exportSnapshot, listExportRecords } from './exports-service.js';

/**
 * Exports of instance and disk snapshots to Amazon EC2. The snapshot lists themselves are the
 * instances, storage and databases areas' routes (/instance-snapshots, /disk-snapshots,
 * /database-snapshots), which the Snapshots page reads.
 */
export function createSnapshotsRoutes(context: LightsailContext): Hono {
  const routes = new Hono();

  routes.post('/snapshots/:name/export', async (c) => {
    const exportRecord = await exportSnapshot(context, c.req.param('name'));
    return c.json({ exportRecord }, 201);
  });

  routes.get('/exports', async (c) => c.json({ exportRecords: await listExportRecords(context) }));

  return routes;
}
