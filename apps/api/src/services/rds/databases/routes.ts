import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { RdsAreaRoutes } from '../rds-context.js';
import {
  deleteDbCluster,
  deleteDbInstance,
  failoverDbCluster,
  listClusterEndpoints,
  listClusterPendingMaintenanceActions,
  listClusterRecommendations,
  listClusterSnapshots,
  listEvents,
  listInstancePendingMaintenanceActions,
  listInstanceRecommendations,
  listInstanceSnapshots,
  listLogFiles,
  promoteReadReplica,
  readLogFile,
  rebootDbInstance,
  startDbCluster,
  startDbInstance,
  stopDbCluster,
  stopDbInstance,
} from './databases-service.js';

const MAX_SNAPSHOT_ID_LENGTH = 255;
const MAX_BACKUP_RETENTION_DAYS = 35;
// RDS identifiers: a letter first, then letters, digits and hyphens, no "--", no trailing "-"
const SNAPSHOT_ID_PATTERN = /^[A-Za-z](?!.*--)[A-Za-z0-9-]*(?<!-)$/;

const snapshotIdSchema = z
  .string()
  .max(MAX_SNAPSHOT_ID_LENGTH)
  .regex(SNAPSHOT_ID_PATTERN, 'Enter a valid snapshot identifier.');

const stopInstanceSchema = z.object({ snapshotId: snapshotIdSchema.optional() });

const rebootInstanceSchema = z.object({ forceFailover: z.boolean().optional() });

const promoteSchema = z.object({
  backupRetentionPeriod: z.number().int().min(0).max(MAX_BACKUP_RETENTION_DAYS).optional(),
});

const deleteSchema = z.object({
  finalSnapshotId: snapshotIdSchema.optional(),
  deleteAutomatedBackups: z.boolean(),
});

const failoverSchema = z.object({ targetInstanceId: z.string().min(1).optional() });

const logContentQuerySchema = z.object({ fileName: z.string().min(1) });

/**
 * The lifecycle actions and per-database reads of the Databases pages. The list and detail
 * reads themselves are the shared GET /db-instances and /db-clusters routes.
 */
export const createDatabasesRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();

  routes.post('/db-instances/:id/stop', validate('json', stopInstanceSchema), async (c) => {
    await stopDbInstance(context, c.req.param('id'), c.req.valid('json').snapshotId);
    return c.body(null, 204);
  });

  routes.post('/db-instances/:id/start', async (c) => {
    await startDbInstance(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.post('/db-instances/:id/reboot', validate('json', rebootInstanceSchema), async (c) => {
    await rebootDbInstance(context, c.req.param('id'), c.req.valid('json').forceFailover);
    return c.body(null, 204);
  });

  routes.post('/db-instances/:id/promote', validate('json', promoteSchema), async (c) => {
    await promoteReadReplica(context, c.req.param('id'), c.req.valid('json').backupRetentionPeriod);
    return c.body(null, 204);
  });

  routes.delete('/db-instances/:id', validate('json', deleteSchema), async (c) => {
    await deleteDbInstance(context, c.req.param('id'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.get('/db-instances/:id/events', async (c) =>
    c.json({ events: await listEvents(context, 'db-instance', c.req.param('id')) }),
  );

  routes.get('/db-instances/:id/logs', async (c) =>
    c.json({ logFiles: await listLogFiles(context, c.req.param('id')) }),
  );

  routes.get(
    '/db-instances/:id/logs/content',
    validate('query', logContentQuerySchema),
    async (c) =>
      c.json({
        content: await readLogFile(context, c.req.param('id'), c.req.valid('query').fileName),
      }),
  );

  routes.get('/db-instances/:id/snapshots', async (c) =>
    c.json({ snapshots: await listInstanceSnapshots(context, c.req.param('id')) }),
  );

  routes.get('/db-instances/:id/pending-maintenance-actions', async (c) =>
    c.json({ actions: await listInstancePendingMaintenanceActions(context, c.req.param('id')) }),
  );

  routes.get('/db-instances/:id/recommendations', async (c) =>
    c.json({ recommendations: await listInstanceRecommendations(context, c.req.param('id')) }),
  );

  routes.post('/db-clusters/:id/stop', async (c) => {
    await stopDbCluster(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.post('/db-clusters/:id/start', async (c) => {
    await startDbCluster(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.post('/db-clusters/:id/failover', validate('json', failoverSchema), async (c) => {
    await failoverDbCluster(context, c.req.param('id'), c.req.valid('json').targetInstanceId);
    return c.body(null, 204);
  });

  routes.delete('/db-clusters/:id', validate('json', deleteSchema), async (c) => {
    await deleteDbCluster(context, c.req.param('id'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.get('/db-clusters/:id/events', async (c) =>
    c.json({ events: await listEvents(context, 'db-cluster', c.req.param('id')) }),
  );

  routes.get('/db-clusters/:id/endpoints', async (c) =>
    c.json({ endpoints: await listClusterEndpoints(context, c.req.param('id')) }),
  );

  routes.get('/db-clusters/:id/snapshots', async (c) =>
    c.json({ snapshots: await listClusterSnapshots(context, c.req.param('id')) }),
  );

  routes.get('/db-clusters/:id/pending-maintenance-actions', async (c) =>
    c.json({ actions: await listClusterPendingMaintenanceActions(context, c.req.param('id')) }),
  );

  routes.get('/db-clusters/:id/recommendations', async (c) =>
    c.json({ recommendations: await listClusterRecommendations(context, c.req.param('id')) }),
  );

  return routes;
};
