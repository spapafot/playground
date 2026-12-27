import {
  CreateDBClusterCommand,
  CreateDBInstanceCommand,
  DeleteDBClusterCommand,
  DeleteDBClusterSnapshotCommand,
  DeleteDBInstanceAutomatedBackupCommand,
  DeleteDBInstanceCommand,
  DeleteDBSnapshotCommand,
  DescribeDBEngineVersionsCommand,
  RDSClient,
  waitUntilDBClusterAvailable,
  waitUntilDBInstanceAvailable,
  DescribeDBClustersCommand,
} from '@aws-sdk/client-rds';
import { DeleteRoleCommand, DeleteRolePolicyCommand, IAMClient } from '@aws-sdk/client-iam';
import { DeleteAliasCommand, KMSClient, ScheduleKeyDeletionCommand } from '@aws-sdk/client-kms';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AutomatedBackupDto } from './automated-backups-service.js';
import type { ExportTaskDto, KmsKeyDto, ServiceRoleDto } from './exports-service.js';
import type { SnapshotDto, UpgradeTargetDto } from './snapshots-service.js';

const NAME_PREFIX = 'lc-rds-backups';
const PASSWORD = 'LcTest-Pass1';
const REQUESTED_PORT = 5433;
const WAIT_SECONDS = 20;
const POLL_INTERVAL_MS = 200;
const POLL_ATTEMPTS = 50;
// ScheduleKeyDeletion's shortest window: keys cannot be deleted at once
const KEY_DELETION_DAYS = 7;

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const rds = clients.provider('rds-backups-live-test', (baseConfig) => new RDSClient(baseConfig));
const iam = clients.provider('rds-backups-live-iam', (baseConfig) => new IAMClient(baseConfig));
const kms = clients.provider('rds-backups-live-kms', (baseConfig) => new KMSClient(baseConfig));
const s3 = clients.s3;
const app = liveApp();

const names = {
  instance: uniqueName(`${NAME_PREFIX}-db`),
  cluster: uniqueName(`${NAME_PREFIX}-cl`),
  bucket: uniqueName(`${NAME_PREFIX}-bucket`),
  role: uniqueName(`${NAME_PREFIX}-role`),
  keyAlias: uniqueName(`${NAME_PREFIX}-key`),
  snapshot: uniqueName(`${NAME_PREFIX}-snap`),
  copy: uniqueName(`${NAME_PREFIX}-copy`),
  defaultKeyCopy: uniqueName(`${NAME_PREFIX}-default-key`),
  systemCopy: uniqueName(`${NAME_PREFIX}-syscopy`),
  clusterSnapshot: uniqueName(`${NAME_PREFIX}-clsnap`),
  exportTask: uniqueName(`${NAME_PREFIX}-x`),
};
const createdKeyIds: string[] = [];
let instanceDeleted = false;

async function json<Body>(path: string, init?: { method: string; body?: unknown }) {
  const response = await app.request(`/api/rds${path}`, {
    method: init?.method ?? 'GET',
    headers: init?.body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = response.status === 204 ? null : ((await response.json()) as Body);
  return { status: response.status, body };
}

async function until<Value>(read: () => Promise<Value>, done: (value: Value) => boolean) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const value = await read();
    if (done(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error('The emulator did not settle in time.');
}

async function snapshotOf(kind: 'db-snapshots' | 'db-cluster-snapshots', id: string) {
  return (await json<{ snapshot: SnapshotDto }>(`/${kind}/${id}`)).body?.snapshot;
}

async function untilAvailable(kind: 'db-snapshots' | 'db-cluster-snapshots', id: string) {
  return until(
    () => snapshotOf(kind, id),
    (snapshot) => snapshot?.status === 'available',
  );
}

async function emptyAndDeleteBucket(bucket: string): Promise<void> {
  const listed = await s3().send(new ListObjectsV2Command({ Bucket: bucket }));
  const objects = (listed.Contents ?? []).map((object) => ({ Key: object.Key }));
  if (objects.length > 0) {
    await s3().send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects } }));
  }
  await s3().send(new DeleteBucketCommand({ Bucket: bucket }));
}

/** The newest PostgreSQL version that still has a newer minor version to upgrade to. */
async function upgradableVersion(): Promise<string | undefined> {
  const { DBEngineVersions = [] } = await rds().send(
    new DescribeDBEngineVersionsCommand({ Engine: 'postgres' }),
  );
  return DBEngineVersions.findLast(({ ValidUpgradeTarget }) =>
    ValidUpgradeTarget?.some((target) => !target.IsMajorVersionUpgrade),
  )?.EngineVersion;
}

describeLive('RDS backups routes (live)', () => {
  beforeAll(async () => {
    await rds().send(
      new CreateDBInstanceCommand({
        DBInstanceIdentifier: names.instance,
        Engine: 'postgres',
        EngineVersion: await upgradableVersion(),
        DBInstanceClass: 'db.t3.micro',
        AllocatedStorage: 20,
        MasterUsername: 'postgres',
        MasterUserPassword: PASSWORD,
        BackupRetentionPeriod: 1,
        Port: REQUESTED_PORT,
      }),
    );
    await rds().send(
      new CreateDBClusterCommand({
        DBClusterIdentifier: names.cluster,
        Engine: 'aurora-postgresql',
        MasterUsername: 'postgres',
        MasterUserPassword: PASSWORD,
        BackupRetentionPeriod: 1,
      }),
    );
    await s3().send(new CreateBucketCommand({ Bucket: names.bucket }));
    await waitUntilDBInstanceAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBInstanceIdentifier: names.instance },
    );
    await waitUntilDBClusterAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBClusterIdentifier: names.cluster },
    );
  });

  afterAll(async () => {
    const ignore = () => undefined;
    for (const id of [names.snapshot, names.copy, names.defaultKeyCopy, names.systemCopy]) {
      await rds()
        .send(new DeleteDBSnapshotCommand({ DBSnapshotIdentifier: id }))
        .catch(ignore);
    }
    await rds()
      .send(
        new DeleteDBClusterSnapshotCommand({ DBClusterSnapshotIdentifier: names.clusterSnapshot }),
      )
      .catch(ignore);
    if (!instanceDeleted) {
      await rds()
        .send(
          new DeleteDBInstanceCommand({
            DBInstanceIdentifier: names.instance,
            SkipFinalSnapshot: true,
            DeleteAutomatedBackups: true,
          }),
        )
        .catch(ignore);
    }
    await rds()
      .send(
        new DeleteDBClusterCommand({
          DBClusterIdentifier: names.cluster,
          SkipFinalSnapshot: true,
          DeleteAutomatedBackups: true,
        }),
      )
      .catch(ignore);
    const backups = (await json<{ automatedBackups: AutomatedBackupDto[] }>('/automated-backups'))
      .body?.automatedBackups;
    for (const backup of backups ?? []) {
      if (backup.databaseId !== names.instance || backup.kind !== 'instance') continue;
      await rds()
        .send(new DeleteDBInstanceAutomatedBackupCommand({ DbiResourceId: backup.resourceId }))
        .catch(ignore);
    }
    await emptyAndDeleteBucket(names.bucket).catch(ignore);
    await iam()
      .send(new DeleteRolePolicyCommand({ RoleName: names.role, PolicyName: 'ExportPolicy' }))
      .catch(ignore);
    await iam()
      .send(new DeleteRoleCommand({ RoleName: names.role }))
      .catch(ignore);
    await kms()
      .send(new DeleteAliasCommand({ AliasName: `alias/${names.keyAlias}` }))
      .catch(ignore);
    for (const keyId of createdKeyIds) {
      await kms()
        .send(
          new ScheduleKeyDeletionCommand({ KeyId: keyId, PendingWindowInDays: KEY_DELETION_DAYS }),
        )
        .catch(ignore);
    }
  });

  it('should take an instance snapshot that records the requested port', async () => {
    const created = await json<{ snapshot: SnapshotDto }>('/db-snapshots', {
      method: 'POST',
      body: { snapshotId: names.snapshot, instanceId: names.instance },
    });
    expect(created.status).toBe(201);
    expect(created.body?.snapshot.status).toBe('creating');

    const snapshot = await untilAvailable('db-snapshots', names.snapshot);

    expect(snapshot).toMatchObject({
      kind: 'instance',
      databaseId: names.instance,
      port: REQUESTED_PORT,
      allocatedStorage: 20,
      snapshotType: 'manual',
    });
    const list = await json<{ snapshots: SnapshotDto[] }>('/db-snapshots');
    expect(list.body?.snapshots.map((item) => item.id)).toContain(names.snapshot);
  });

  it('should list the system snapshot of a new DB instance, and copy it as a manual one', async () => {
    // Arrange: RDS takes the first backup itself once the instance is available
    const system = await until(
      async () =>
        (await json<{ snapshots: SnapshotDto[] }>('/db-snapshots')).body?.snapshots.find(
          (item) => item.databaseId === names.instance && item.snapshotType === 'automated',
        ),
      (item) => item?.status === 'available',
    );
    const path = `/db-snapshots/${encodeURIComponent(system?.id ?? '')}`;

    // Act
    const opened = await json<{ snapshot: SnapshotDto }>(path);
    const upgraded = await json(path, { method: 'PATCH', body: { engineVersion: '17.4' } });
    const copied = await json(`${path}/copy`, {
      method: 'POST',
      body: { targetSnapshotId: names.systemCopy, copyTags: true },
    });
    const copy = await untilAvailable('db-snapshots', names.systemCopy);

    // Assert
    expect(system?.id).toMatch(new RegExp(`^rds:${names.instance}-`));
    expect(opened.body?.snapshot).toEqual(system);
    expect(upgraded.status).toBe(400);
    expect(copied.status).toBe(201);
    expect(copy).toMatchObject({ snapshotType: 'manual', databaseId: names.instance });
    const deleted = await json(`/db-snapshots/${names.systemCopy}`, { method: 'DELETE' });
    expect(deleted.status).toBe(204);
  });

  it('should answer 409 for a snapshot name that is taken', async () => {
    const duplicate = await json('/db-snapshots', {
      method: 'POST',
      body: { snapshotId: names.snapshot, instanceId: names.instance },
    });

    expect(duplicate.status).toBe(409);
  });

  // Proves something only on an emulator where nothing has used the key yet
  it('should list the default key of RDS', async () => {
    // Act
    const { body } = await json<{ keys: KmsKeyDto[] }>('/export/kms-keys');

    // Assert
    expect(body?.keys).toContainEqual(
      expect.objectContaining({ aliases: ['alias/aws/rds'], keyManager: 'AWS' }),
    );
  });

  it('should copy a snapshot encrypted with a key created through the picker route', async () => {
    const key = await json<{ key: KmsKeyDto }>('/export/kms-keys', {
      method: 'POST',
      body: { alias: names.keyAlias },
    });
    expect(key.status).toBe(201);
    createdKeyIds.push(key.body?.key.id ?? '');
    const keys = await json<{ keys: KmsKeyDto[] }>('/export/kms-keys');
    expect(keys.body?.keys).toContainEqual(
      expect.objectContaining({ id: key.body?.key.id, aliases: [`alias/${names.keyAlias}`] }),
    );

    const copied = await json<{ snapshot: SnapshotDto }>(`/db-snapshots/${names.snapshot}/copy`, {
      method: 'POST',
      body: { targetSnapshotId: names.copy, copyTags: true, kmsKeyId: key.body?.key.arn },
    });
    expect(copied.status).toBe(201);
    const copy = await untilAvailable('db-snapshots', names.copy);

    expect(copy?.encrypted).toBe(true);
    expect(copy?.sourceSnapshot).toMatch(new RegExp(`:snapshot:${names.snapshot}$`));
  });

  it('should encrypt a copy with the default key by its alias', async () => {
    // Act
    const copied = await json(`/db-snapshots/${names.snapshot}/copy`, {
      method: 'POST',
      body: {
        targetSnapshotId: names.defaultKeyCopy,
        copyTags: false,
        kmsKeyId: 'alias/aws/rds',
      },
    });
    const copy = await untilAvailable('db-snapshots', names.defaultKeyCopy);
    const { body } = await json<{ keys: KmsKeyDto[] }>('/export/kms-keys');

    // Assert
    expect(copied.status).toBe(201);
    const defaultKey = body?.keys.find(({ aliases }) => aliases.includes('alias/aws/rds'));
    expect(defaultKey?.keyManager).toBe('AWS');
    expect(copy).toMatchObject({ encrypted: true, kmsKeyId: defaultKey?.arn });
  });

  it('should upgrade a copy to a newer version and refuse the way back', async () => {
    const path = `/db-snapshots/${names.copy}`;
    const before = await snapshotOf('db-snapshots', names.copy);
    const { body } = await json<{ upgradeTargets: UpgradeTargetDto[] }>(`${path}/upgrade-targets`);
    const target = body?.upgradeTargets.find(({ isMajorUpgrade }) => !isMajorUpgrade);
    expect(target).toBeDefined();
    const engineVersion = target?.version;

    const upgraded = await json(path, { method: 'PATCH', body: { engineVersion } });

    expect(upgraded.status).toBe(200);
    const after = await untilAvailable('db-snapshots', names.copy);
    expect(after?.engineVersion).toBe(engineVersion);
    const back = await json(path, {
      method: 'PATCH',
      body: { engineVersion: before?.engineVersion },
    });
    expect(back.status).toBe(400);
  });

  it('should take a cluster snapshot without a port or storage', async () => {
    const created = await json('/db-cluster-snapshots', {
      method: 'POST',
      body: { snapshotId: names.clusterSnapshot, clusterId: names.cluster },
    });
    expect(created.status).toBe(201);

    const snapshot = await untilAvailable('db-cluster-snapshots', names.clusterSnapshot);

    expect(snapshot).toMatchObject({ kind: 'cluster', port: null, allocatedStorage: null });
  });

  it('should delete a new export role again with its policy', async () => {
    const path = '/export/service-roles';
    const roleName = `${names.role}-unused`;
    const body = { roleName, bucketName: names.bucket };
    expect((await json(path, { method: 'POST', body })).status).toBe(201);

    const deleted = await json(`${path}/${roleName}`, { method: 'DELETE' });

    expect(deleted.status).toBe(204);
    const { body: left } = await json<{ roles: ServiceRoleDto[] }>(path);
    expect(left?.roles.map((role) => role.name)).not.toContain(roleName);
    expect((await json(`${path}/${roleName}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('should export a snapshot with a role created for the bucket and write the files', async () => {
    const role = await json<{ role: ServiceRoleDto }>('/export/service-roles', {
      method: 'POST',
      body: { roleName: names.role, bucketName: names.bucket },
    });
    expect(role.status).toBe(201);
    const roles = await json<{ roles: ServiceRoleDto[] }>('/export/service-roles');
    expect(roles.body?.roles).toContainEqual(
      expect.objectContaining({
        name: names.role,
        servicePrincipals: ['export.rds.amazonaws.com'],
      }),
    );
    const buckets = await json<{ buckets: { name: string }[] }>('/export/s3-buckets');
    expect(buckets.body?.buckets.map((bucket) => bucket.name)).toContain(names.bucket);
    const snapshot = await snapshotOf('db-snapshots', names.snapshot);

    const started = await json<{ exportTask: ExportTaskDto }>('/export-tasks', {
      method: 'POST',
      body: {
        exportTaskId: names.exportTask,
        sourceArn: snapshot?.arn,
        s3Bucket: names.bucket,
        s3Prefix: 'exports',
        iamRoleArn: role.body?.role.arn,
        kmsKeyId: createdKeyIds[0],
      },
    });
    expect(started.status).toBe(201);
    const task = await until(
      async () =>
        (await json<{ exportTasks: ExportTaskDto[] }>('/export-tasks')).body?.exportTasks.find(
          (item) => item.id === names.exportTask,
        ),
      (item) => item?.status === 'COMPLETE' || item?.status === 'FAILED',
    );

    expect(task).toMatchObject({ status: 'COMPLETE', s3Prefix: 'exports', sourceType: 'SNAPSHOT' });
    const objects = await s3().send(
      new ListObjectsV2Command({ Bucket: names.bucket, Prefix: `exports/${names.exportTask}/` }),
    );
    expect((objects.Contents ?? []).map((object) => object.Key)).toContainEqual(
      `exports/${names.exportTask}/export_info_${names.exportTask}.json`,
    );
    const cancel = await json(`/export-tasks/${names.exportTask}/cancel`, { method: 'POST' });
    expect(cancel.status).toBe(409);
  });

  it('should refuse an export identifier RDS would refuse', async () => {
    const response = await json('/export-tasks', {
      method: 'POST',
      body: {
        exportTaskId: '1bad--id',
        sourceArn: 'arn:aws:rds:us-east-1:000000000000:snapshot:x',
        s3Bucket: names.bucket,
        iamRoleArn: 'arn:aws:iam::000000000000:role/x',
        kmsKeyId: 'alias/aws/rds',
      },
    });

    expect(response.status).toBe(400);
  });

  it('should list the active backups, then delete the one an instance delete retained', async () => {
    const active = await json<{ automatedBackups: AutomatedBackupDto[] }>('/automated-backups');
    expect(active.body?.automatedBackups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'instance', databaseId: names.instance, status: 'active' }),
        expect.objectContaining({ kind: 'cluster', databaseId: names.cluster, status: 'active' }),
      ]),
    );
    await rds().send(
      new DeleteDBInstanceCommand({
        DBInstanceIdentifier: names.instance,
        SkipFinalSnapshot: true,
        DeleteAutomatedBackups: false,
      }),
    );
    instanceDeleted = true;
    const retained = await until(
      async () =>
        (
          await json<{ automatedBackups: AutomatedBackupDto[] }>('/automated-backups')
        ).body?.automatedBackups.find(
          (backup) => backup.databaseId === names.instance && backup.status === 'retained',
        ),
      (backup) => backup !== undefined,
    );

    const deleted = await json(`/automated-backups/instances/${retained?.resourceId}`, {
      method: 'DELETE',
    });

    expect(deleted.status).toBe(204);
    const again = await json(`/automated-backups/instances/${retained?.resourceId}`, {
      method: 'DELETE',
    });
    expect(again.status).toBe(404);
  });

  it('should delete the backup that a cluster delete retained', async () => {
    const id = uniqueName('lc-rds-backups-ret');
    await rds().send(
      new CreateDBClusterCommand({
        DBClusterIdentifier: id,
        Engine: 'aurora-postgresql',
        MasterUsername: 'playground',
        ManageMasterUserPassword: true,
      }),
    );
    await until(
      async () =>
        (await rds().send(new DescribeDBClustersCommand({ DBClusterIdentifier: id })))
          .DBClusters?.[0]?.Status,
      (status) => status === 'available',
    );
    await rds().send(
      new DeleteDBClusterCommand({
        DBClusterIdentifier: id,
        SkipFinalSnapshot: true,
        DeleteAutomatedBackups: false,
      }),
    );
    const find = async () =>
      (
        await json<{ automatedBackups: AutomatedBackupDto[] }>('/automated-backups')
      ).body?.automatedBackups.find(
        (backup) => backup.databaseId === id && backup.status === 'retained',
      );
    const retained = await until(find, (backup) => backup !== undefined);

    const deleted = await json(`/automated-backups/clusters/${retained?.resourceId}`, {
      method: 'DELETE',
    });

    expect(deleted.status).toBe(204);
    expect(await find()).toBeUndefined();
  });

  it('should delete the snapshots', async () => {
    for (const id of [names.copy, names.snapshot]) {
      expect((await json(`/db-snapshots/${id}`, { method: 'DELETE' })).status).toBe(204);
    }
    const deleted = await json(`/db-cluster-snapshots/${names.clusterSnapshot}`, {
      method: 'DELETE',
    });
    expect(deleted.status).toBe(204);

    expect((await json(`/db-snapshots/${names.snapshot}`)).status).toBe(404);
  });
});
