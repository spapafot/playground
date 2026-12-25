import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { RdsAreaRoutes } from '../rds-context.js';
import {
  deleteClusterAutomatedBackup,
  deleteInstanceAutomatedBackup,
  listAutomatedBackups,
} from './automated-backups-service.js';
import {
  cancelExportTask,
  createExportRole,
  deleteExportRole,
  createKmsKey,
  listExportTasks,
  listKmsKeys,
  listS3Buckets,
  listServiceRoles,
  startExportTask,
} from './exports-service.js';
import {
  copyClusterSnapshot,
  copyInstanceSnapshot,
  createClusterSnapshot,
  createInstanceSnapshot,
  deleteClusterSnapshot,
  deleteInstanceSnapshot,
  getClusterSnapshot,
  getInstanceSnapshot,
  listClusterSnapshots,
  listInstanceSnapshots,
  listUpgradeTargets,
  upgradeInstanceSnapshot,
} from './snapshots-service.js';

const MAX_SNAPSHOT_ID_LENGTH = 255;
const MAX_EXPORT_ID_LENGTH = 60;
const MAX_DATABASE_ID_LENGTH = 63;
const MAX_EXPORT_ONLY_ITEMS = 100;
const MAX_ENGINE_VERSION_LENGTH = 64;
const MAX_KMS_DESCRIPTION_LENGTH = 8192;
// RDS identifiers: a letter first, then letters, digits and hyphens, no "--", no trailing "-"
const RDS_ID_PATTERN = /^[A-Za-z](?!.*--)[A-Za-z0-9-]*(?<!-)$/;
// S3's own rule for bucket names
const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
// IAM's own rule for role names
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
// KMS alias names, "alias/" optional; "aws/" is reserved for AWS managed keys. The lookaheads
// stop "alias/aws/..." from matching by skipping the optional prefix
const KMS_ALIAS_PATTERN = /^(?:alias\/)?(?!aws\/)(?!alias\/)[\w/-]{1,250}$/;

function rdsIdentifier(maxLength: number, message: string) {
  return z.string().max(maxLength).regex(RDS_ID_PATTERN, message);
}

const snapshotIdSchema = rdsIdentifier(
  MAX_SNAPSHOT_ID_LENGTH,
  'Enter a valid snapshot identifier.',
);
const databaseIdSchema = z.string().min(1).max(MAX_DATABASE_ID_LENGTH);

const createInstanceSnapshotSchema = z.object({
  snapshotId: snapshotIdSchema,
  instanceId: databaseIdSchema,
});

const createClusterSnapshotSchema = z.object({
  snapshotId: snapshotIdSchema,
  clusterId: databaseIdSchema,
});

const copySnapshotSchema = z.object({
  targetSnapshotId: snapshotIdSchema,
  copyTags: z.boolean(),
  kmsKeyId: z.string().min(1).optional(),
});

const upgradeSnapshotSchema = z.object({
  engineVersion: z.string().min(1).max(MAX_ENGINE_VERSION_LENGTH),
});

const startExportTaskSchema = z.object({
  exportTaskId: rdsIdentifier(MAX_EXPORT_ID_LENGTH, 'Enter a valid export identifier.'),
  sourceArn: z.string().startsWith('arn:'),
  s3Bucket: z.string().regex(BUCKET_NAME_PATTERN, 'Enter a valid bucket name.'),
  s3Prefix: z.string().min(1).optional(),
  iamRoleArn: z.string().startsWith('arn:'),
  kmsKeyId: z.string().min(1),
  exportOnly: z.array(z.string().min(1)).min(1).max(MAX_EXPORT_ONLY_ITEMS).optional(),
});

const createExportRoleSchema = z.object({
  roleName: z.string().regex(ROLE_NAME_PATTERN),
  bucketName: z.string().regex(BUCKET_NAME_PATTERN, 'Enter a valid bucket name.'),
});

const createKmsKeySchema = z.object({
  alias: z.string().regex(KMS_ALIAS_PATTERN, 'Enter a valid alias.').optional(),
  description: z.string().max(MAX_KMS_DESCRIPTION_LENGTH).optional(),
});

/**
 * Snapshots, exports to Amazon S3 and automated backups. Restoring a snapshot
 * (POST .../:id/restore) belongs to the create area.
 */
export const createBackupsRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/db-snapshots', async (c) =>
    c.json({ snapshots: await listInstanceSnapshots(context) }),
  );

  routes.post('/db-snapshots', validate('json', createInstanceSnapshotSchema), async (c) =>
    c.json({ snapshot: await createInstanceSnapshot(context, c.req.valid('json')) }, 201),
  );

  routes.get('/db-snapshots/:id', async (c) =>
    c.json({ snapshot: await getInstanceSnapshot(context, c.req.param('id')) }),
  );

  routes.post('/db-snapshots/:id/copy', validate('json', copySnapshotSchema), async (c) =>
    c.json(
      { snapshot: await copyInstanceSnapshot(context, c.req.param('id'), c.req.valid('json')) },
      201,
    ),
  );

  routes.get('/db-snapshots/:id/upgrade-targets', async (c) =>
    c.json({ upgradeTargets: await listUpgradeTargets(context, c.req.param('id')) }),
  );

  routes.patch('/db-snapshots/:id', validate('json', upgradeSnapshotSchema), async (c) =>
    c.json({
      snapshot: await upgradeInstanceSnapshot(
        context,
        c.req.param('id'),
        c.req.valid('json').engineVersion,
      ),
    }),
  );

  routes.delete('/db-snapshots/:id', async (c) => {
    await deleteInstanceSnapshot(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/db-cluster-snapshots', async (c) =>
    c.json({ snapshots: await listClusterSnapshots(context) }),
  );

  routes.post('/db-cluster-snapshots', validate('json', createClusterSnapshotSchema), async (c) =>
    c.json({ snapshot: await createClusterSnapshot(context, c.req.valid('json')) }, 201),
  );

  routes.get('/db-cluster-snapshots/:id', async (c) =>
    c.json({ snapshot: await getClusterSnapshot(context, c.req.param('id')) }),
  );

  routes.post('/db-cluster-snapshots/:id/copy', validate('json', copySnapshotSchema), async (c) =>
    c.json(
      { snapshot: await copyClusterSnapshot(context, c.req.param('id'), c.req.valid('json')) },
      201,
    ),
  );

  routes.delete('/db-cluster-snapshots/:id', async (c) => {
    await deleteClusterSnapshot(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/export-tasks', async (c) => c.json({ exportTasks: await listExportTasks(context) }));

  routes.post('/export-tasks', validate('json', startExportTaskSchema), async (c) =>
    c.json({ exportTask: await startExportTask(context, c.req.valid('json')) }, 201),
  );

  routes.post('/export-tasks/:id/cancel', async (c) => {
    await cancelExportTask(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/automated-backups', async (c) =>
    c.json({ automatedBackups: await listAutomatedBackups(context) }),
  );

  routes.delete('/automated-backups/instances/:resourceId', async (c) => {
    await deleteInstanceAutomatedBackup(context, c.req.param('resourceId'));
    return c.body(null, 204);
  });

  routes.delete('/automated-backups/clusters/:resourceId', async (c) => {
    await deleteClusterAutomatedBackup(context, c.req.param('resourceId'));
    return c.body(null, 204);
  });

  routes.get('/export/s3-buckets', async (c) => c.json({ buckets: await listS3Buckets(context) }));

  routes.get('/export/service-roles', async (c) =>
    c.json({ roles: await listServiceRoles(context) }),
  );

  routes.post('/export/service-roles', validate('json', createExportRoleSchema), async (c) =>
    c.json({ role: await createExportRole(context, c.req.valid('json')) }, 201),
  );

  routes.delete(
    '/export/service-roles/:roleName',
    validate('param', createExportRoleSchema.pick({ roleName: true })),
    async (c) => {
      await deleteExportRole(context, c.req.valid('param').roleName);
      return c.body(null, 204);
    },
  );

  routes.get('/export/kms-keys', async (c) => c.json({ keys: await listKmsKeys(context) }));

  routes.post('/export/kms-keys', validate('json', createKmsKeySchema), async (c) =>
    c.json({ key: await createKmsKey(context, c.req.valid('json')) }, 201),
  );

  return routes;
};
