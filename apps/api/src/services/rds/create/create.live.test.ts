import net from 'node:net';
import {
  CreateDBSnapshotCommand,
  DeleteDBClusterCommand,
  DeleteDBInstanceCommand,
  DeleteDBSnapshotCommand,
  DescribeDBClustersCommand,
  DescribeDBInstancesCommand,
  RDSClient,
  waitUntilDBClusterAvailable,
  waitUntilDBInstanceAvailable,
  waitUntilDBSnapshotAvailable,
} from '@aws-sdk/client-rds';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, listenerPorts, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { DbClusterDto, DbInstanceDto } from '../shared/rds-dtos.js';

const NAME_PREFIX = 'lc-rds-create';
const PASSWORD = 'LcCreate-Pass1';
const WAIT_SECONDS = 20;
const SETTLE_MS = 1500;
const SOCKET_TIMEOUT_MS = 5000;
// PostgreSQL's SSLRequest: length 8, then the request code 80877103
const POSTGRES_SSL_REQUEST = Buffer.from([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f]);

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const rds = clients.provider('rds-create-live-test', (baseConfig) => new RDSClient(baseConfig));
const app = liveApp();
const snapshots: string[] = [];

interface GroupOption {
  name: string;
  isDefault: boolean;
}

interface JsonResponse<Body> {
  status: number;
  body: Body;
}

async function send<Body>(
  method: string,
  path: string,
  body?: unknown,
): Promise<JsonResponse<Body>> {
  const response = await app.request(`/api/rds${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Body };
}

function waitForInstance(id: string): Promise<unknown> {
  return waitUntilDBInstanceAvailable(
    { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
    { DBInstanceIdentifier: id },
  );
}

// The emulator moves LatestRestorableTime in 5-second steps and refuses a point-in-time restore
// until it has passed the instance's creation time
const RESTORABLE_POLL_MS = 500;

async function waitForRestorableTime(id: string): Promise<void> {
  const deadline = Date.now() + WAIT_SECONDS * 1000;
  while (Date.now() < deadline) {
    const result = await rds().send(new DescribeDBInstancesCommand({ DBInstanceIdentifier: id }));
    const instance = result.DBInstances?.[0];
    const latest = instance?.LatestRestorableTime?.getTime() ?? 0;
    if (latest >= (instance?.InstanceCreateTime?.getTime() ?? Number.POSITIVE_INFINITY)) return;
    await new Promise((resolve) => setTimeout(resolve, RESTORABLE_POLL_MS));
  }
  throw new Error(`${id} has no restorable time after ${WAIT_SECONDS} s`);
}

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
}

/** Resolves with the first byte the server answers to the request. */
function firstByte(host: string, port: number, request: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(SOCKET_TIMEOUT_MS, () => socket.destroy(new Error('socket timeout')));
    socket.once('connect', () => socket.write(request));
    socket.once('data', (data: Buffer) => {
      socket.destroy();
      resolve(data.toString('latin1', 0, 1));
    });
    socket.once('error', reject);
  });
}

async function deleteEverything(): Promise<void> {
  const instances = (await rds().send(new DescribeDBInstancesCommand({}))).DBInstances ?? [];
  for (const instance of instances) {
    if (!instance.DBInstanceIdentifier?.startsWith(NAME_PREFIX)) continue;
    await rds()
      .send(
        new DeleteDBInstanceCommand({
          DBInstanceIdentifier: instance.DBInstanceIdentifier,
          SkipFinalSnapshot: true,
          DeleteAutomatedBackups: true,
        }),
      )
      .catch(() => undefined);
  }
  await settle();
  const clusters = (await rds().send(new DescribeDBClustersCommand({}))).DBClusters ?? [];
  for (const cluster of clusters) {
    if (!cluster.DBClusterIdentifier?.startsWith(NAME_PREFIX)) continue;
    await rds()
      .send(
        new DeleteDBClusterCommand({
          DBClusterIdentifier: cluster.DBClusterIdentifier,
          SkipFinalSnapshot: true,
        }),
      )
      .catch(() => undefined);
  }
  for (const id of snapshots) {
    await rds()
      .send(new DeleteDBSnapshotCommand({ DBSnapshotIdentifier: id }))
      .catch(() => undefined);
  }
}

describeLive('RDS create routes (live)', () => {
  let postgresId: string;

  beforeAll(async () => {
    postgresId = uniqueName(`${NAME_PREFIX}-pg`);
    const response = await send<{ instance: DbInstanceDto }>('POST', '/db-instances', {
      id: postgresId,
      engine: 'postgres',
      instanceClass: 'db.t4g.micro',
      storageType: 'gp3',
      allocatedStorage: 20,
      masterUsername: 'postgres',
      masterPassword: PASSWORD,
      publiclyAccessible: false,
      backupRetentionPeriod: 1,
      monitoring: { databaseInsightsMode: 'standard', performanceInsights: true },
    });
    expect(response.status).toBe(201);
    await waitForInstance(postgresId);
  });

  afterAll(async () => {
    await deleteEverything();
  });

  it('should publish a dialable PostgreSQL endpoint that answers the SSLRequest', async () => {
    const { body } = await send<{ instance: DbInstanceDto }>('GET', `/db-instances/${postgresId}`);

    const port = body.instance.endpoint?.port ?? 0;
    expect(body.instance.endpoint?.address).toBe('127.0.0.1');
    expect(port).toBeGreaterThanOrEqual(listenerPorts.min);
    expect(port).toBeLessThanOrEqual(listenerPorts.max);
    expect(await firstByte('127.0.0.1', port, POSTGRES_SSL_REQUEST)).toBe('S');
  });

  it('should create an Aurora cluster with the Data API, its writer and a replica', async () => {
    const clusterId = uniqueName(`${NAME_PREFIX}-apg`);

    const response = await send<{ cluster: DbClusterDto; instances: DbInstanceDto[] }>(
      'POST',
      '/db-clusters',
      {
        id: clusterId,
        engine: 'aurora-postgresql',
        masterUsername: 'postgres',
        manageMasterPassword: true,
        serverlessV2Scaling: { minCapacity: 0.5, maxCapacity: 2 },
        storageType: 'aurora-iopt1',
        enableHttpEndpoint: true,
        writer: { instanceClass: 'db.serverless', publiclyAccessible: false },
        createReplica: true,
      },
    );

    expect(response.status).toBe(201);
    expect(response.body.cluster.httpEndpointEnabled).toBe(true);
    expect(response.body.cluster.masterUserSecret?.arn).toMatch(/^arn:aws:secretsmanager:/);
    expect(response.body.cluster.endpoint?.address).toBe('127.0.0.1');
    expect(response.body.instances.map((instance) => instance.id)).toEqual([
      `${clusterId}-instance-1`,
      expect.stringMatching(new RegExp(`^${clusterId}-instance-1-us-east-1[b-c]$`)),
    ]);

    // Another maximum leaves the minimum alone
    await waitUntilDBClusterAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBClusterIdentifier: clusterId },
    );
    await send('PATCH', `/db-clusters/${clusterId}`, {
      applyImmediately: true,
      serverlessV2Scaling: { maxCapacity: 4 },
    });
    const { body } = await send<{ cluster: DbClusterDto }>('GET', `/db-clusters/${clusterId}`);
    expect(body.cluster.serverlessV2Scaling).toMatchObject({ minCapacity: 0.5, maxCapacity: 4 });

    // A form that still shows the old range is refused
    const refused = await send('PATCH', `/db-clusters/${clusterId}`, {
      applyImmediately: true,
      serverlessV2Scaling: { minCapacity: 3 },
      loaded: { capacity: { minCapacity: 0.5, maxCapacity: 2 } },
    });
    expect(refused.status).toBe(409);
  });

  it('should give every instance of an older Aurora cluster the version of the cluster', async () => {
    // Arrange: 16 isn't the default major version, which RDS takes when a member names none
    const clusterId = uniqueName(`${NAME_PREFIX}-old`);
    const parameterGroupName = 'default.aurora-postgresql16';
    const member = { engineVersion: '16.13', parameterGroups: [{ name: parameterGroupName }] };
    const writer = { instanceClass: 'db.r6g.large', parameterGroupName };

    // Act
    const created = await send<{ instances: DbInstanceDto[] }>('POST', '/db-clusters', {
      id: clusterId,
      engine: 'aurora-postgresql',
      engineVersion: '16.13',
      masterUsername: 'postgres',
      masterPassword: PASSWORD,
      writer,
      createReplica: true,
    });
    await waitUntilDBClusterAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBClusterIdentifier: clusterId },
    );
    const reader = await send<{ instance: DbInstanceDto }>('POST', '/db-instances', {
      id: uniqueName(`${NAME_PREFIX}-old-reader`),
      engine: 'aurora-postgresql',
      clusterId,
      ...writer,
    });
    const restored = await send<{ instances: DbInstanceDto[] }>(
      'POST',
      `/db-clusters/${clusterId}/restore-point-in-time`,
      { id: uniqueName(`${NAME_PREFIX}-old-pitr`), writer },
    );

    // Assert
    expect([created.status, reader.status, restored.status]).toEqual([201, 201, 201]);
    expect(created.body.instances).toMatchObject([member, member]);
    expect(reader.body.instance).toMatchObject(member);
    expect(restored.body.instances).toMatchObject([member]);
  }, 60_000);

  it('should keep a change pending until it is applied immediately', async () => {
    const pending = await send<{ instance: DbInstanceDto }>(
      'PATCH',
      `/db-instances/${postgresId}`,
      { applyImmediately: false, instanceClass: 'db.t4g.small' },
    );
    expect(pending.body.instance.pendingModifiedValues).toMatchObject({
      DBInstanceClass: 'db.t4g.small',
    });
    await waitForInstance(postgresId);

    await send('PATCH', `/db-instances/${postgresId}`, {
      applyImmediately: true,
      instanceClass: 'db.t4g.small',
    });
    await settle();
    await waitForInstance(postgresId);

    const { body } = await send<{ instance: DbInstanceDto }>('GET', `/db-instances/${postgresId}`);
    expect(body.instance.instanceClass).toBe('db.t4g.small');
    expect(body.instance.pendingModifiedValues).toEqual({});
  });

  it('should refuse other IOPS when somebody left a new size for the maintenance window', async () => {
    // Arrange
    const read = async () =>
      (await send<{ instance: DbInstanceDto }>('GET', `/db-instances/${postgresId}`)).body.instance;
    const { storageType, allocatedStorage, iops, storageThroughput, maxAllocatedStorage } =
      await read();
    const storage = { storageType, allocatedStorage, iops, storageThroughput, maxAllocatedStorage };
    const save = (loadedStorage: object) =>
      send('PATCH', `/db-instances/${postgresId}`, {
        applyImmediately: false,
        maxAllocatedStorage: 200,
        loaded: { storage: loadedStorage },
      });
    await send('PATCH', `/db-instances/${postgresId}`, {
      applyImmediately: false,
      allocatedStorage: 50,
    });
    await waitForInstance(postgresId);

    // Act
    const refused = await save(storage);
    const saved = await save({ ...storage, allocatedStorage: 50 });

    // Assert
    expect(refused.status).toBe(409);
    expect(saved.status).toBe(200);
    await waitForInstance(postgresId);
    expect(await read()).toMatchObject({
      maxAllocatedStorage: 200,
      pendingModifiedValues: { AllocatedStorage: 50 },
    });
  });

  it('should turn storage autoscaling off, keep it off and turn it on again', async () => {
    // Arrange: a new size waits for the maintenance window, so the current one turns it off
    const save = async (change: object) => {
      const { status } = await send('PATCH', `/db-instances/${postgresId}`, {
        applyImmediately: false,
        ...change,
      });
      expect(status).toBe(200);
      await settle();
      await waitForInstance(postgresId);
      const { body } = await send<{ instance: DbInstanceDto }>(
        'GET',
        `/db-instances/${postgresId}`,
      );
      return body.instance;
    };
    const before = await save({ maxAllocatedStorage: 200 });

    // Act
    const off = await save({ maxAllocatedStorage: before.allocatedStorage });
    const stillOff = await save({ copyTagsToSnapshot: !before.copyTagsToSnapshot });
    const on = await save({ maxAllocatedStorage: 200 });

    // Assert
    expect(off.maxAllocatedStorage).toBeNull();
    expect(stillOff).toMatchObject({
      maxAllocatedStorage: null,
      copyTagsToSnapshot: !before.copyTagsToSnapshot,
    });
    expect(on.maxAllocatedStorage).toBe(200);
  });

  it('should keep a security group that was added since the form was opened', async () => {
    // Arrange: the default group stays in place, the other two are only names to the emulator
    const read = async () =>
      (await send<{ instance: DbInstanceDto }>('GET', `/db-instances/${postgresId}`)).body.instance;
    const opened = (await read()).securityGroups.map((group) => group.id);
    const elsewhere = 'sg-00000000000000abc';
    await send('PATCH', `/db-instances/${postgresId}`, {
      applyImmediately: true,
      vpcSecurityGroupIds: [...opened, elsewhere],
    });
    await waitForInstance(postgresId);

    // Act
    await send('PATCH', `/db-instances/${postgresId}`, {
      applyImmediately: true,
      vpcSecurityGroupIds: [...opened, 'sg-00000000000000def'],
      loaded: { vpcSecurityGroupIds: opened },
    });
    await waitForInstance(postgresId);

    // Assert
    expect((await read()).securityGroups.map((group) => group.id).sort()).toEqual(
      [...opened, elsewhere, 'sg-00000000000000def'].sort(),
    );
  });

  it('should answer the valid storage modifications', async () => {
    const { body } = await send<{ storage: { storageType: string }[] }>(
      'GET',
      `/db-instances/${postgresId}/valid-modifications`,
    );

    expect(body.storage.map((storage) => storage.storageType)).toEqual(
      expect.arrayContaining(['gp3', 'io1']),
    );
  });

  it('should create a read replica and restore to the latest time and from a snapshot', async () => {
    await waitForRestorableTime(postgresId);
    const replica = await send<{ instance: DbInstanceDto }>(
      'POST',
      `/db-instances/${postgresId}/read-replicas`,
      { id: uniqueName(`${NAME_PREFIX}-rr`), instanceClass: 'db.t4g.micro' },
    );
    const restored = await send<{ instance: DbInstanceDto }>(
      'POST',
      `/db-instances/${postgresId}/restore-point-in-time`,
      { id: uniqueName(`${NAME_PREFIX}-pitr`) },
    );
    const snapshotId = uniqueName(`${NAME_PREFIX}-snap`);
    await rds().send(
      new CreateDBSnapshotCommand({
        DBSnapshotIdentifier: snapshotId,
        DBInstanceIdentifier: postgresId,
      }),
    );
    snapshots.push(snapshotId);
    await waitUntilDBSnapshotAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBSnapshotIdentifier: snapshotId },
    );
    const source = await send<{ snapshot: { engine: string } }>(
      'GET',
      `/create-options/db-snapshots/${snapshotId}`,
    );
    const fromSnapshot = await send<{ instance: DbInstanceDto }>(
      'POST',
      `/db-snapshots/${snapshotId}/restore`,
      { id: uniqueName(`${NAME_PREFIX}-rest`), instanceClass: 'db.t4g.micro' },
    );

    expect(replica.status).toBe(201);
    expect(replica.body.instance.readReplicaSourceId).toBe(postgresId);
    expect(restored.status).toBe(201);
    expect(source.body.snapshot.engine).toBe('postgres');
    expect(fromSnapshot.status).toBe(201);
    expect(fromSnapshot.body.instance.endpoint?.address).toBe('127.0.0.1');
  });

  it('should offer the groups of the new major version for an upgraded database and its snapshot', async () => {
    // Arrange: an upgrade keeps the groups of the old major version, in the snapshot too
    const upgradedId = uniqueName(`${NAME_PREFIX}-up`);
    await send('POST', '/db-instances', {
      id: upgradedId,
      engine: 'postgres',
      engineVersion: '16.4',
      instanceClass: 'db.t4g.micro',
      storageType: 'gp3',
      allocatedStorage: 20,
      masterUsername: 'postgres',
      masterPassword: PASSWORD,
      backupRetentionPeriod: 1,
    });
    await waitForInstance(upgradedId);
    const upgrade = await send('PATCH', `/db-instances/${upgradedId}`, {
      engineVersion: '17.9',
      applyImmediately: true,
    });
    expect(upgrade.status).toBe(200);
    await settle();
    await waitForInstance(upgradedId);
    await waitForRestorableTime(upgradedId);
    const snapshotId = uniqueName(`${NAME_PREFIX}-up-snap`);
    snapshots.push(snapshotId);
    await rds().send(
      new CreateDBSnapshotCommand({
        DBSnapshotIdentifier: snapshotId,
        DBInstanceIdentifier: upgradedId,
      }),
    );
    await waitUntilDBSnapshotAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBSnapshotIdentifier: snapshotId },
    );
    const { instance: upgraded } = (
      await send<{ instance: DbInstanceDto }>('GET', `/db-instances/${upgradedId}`)
    ).body;
    const { snapshot } = (
      await send<{ snapshot: { engineVersion: string; optionGroupName: string } }>(
        'GET',
        `/create-options/db-snapshots/${snapshotId}`,
      )
    ).body;
    expect(upgraded.engineVersion).toBe('17.9');
    expect(upgraded.parameterGroups[0]?.name).toBe('default.postgres16');
    expect(snapshot).toMatchObject({
      engineVersion: '17.9',
      optionGroupName: 'default:postgres-16',
    });

    // Act: the form takes the default groups that its version offers, as here
    const { optionGroups } = (
      await send<{ optionGroups: GroupOption[] }>(
        'GET',
        '/create-options/option-groups?engine=postgres&majorVersion=17',
      )
    ).body;
    const { parameterGroups } = (
      await send<{ parameterGroups: GroupOption[] }>(
        'GET',
        '/create-options/parameter-groups?family=postgres17',
      )
    ).body;
    const groups = {
      optionGroupName: optionGroups.find((group) => group.isDefault)?.name,
      parameterGroupName: parameterGroups.find((group) => group.isDefault)?.name,
    };
    const restores = [
      await send<{ instance: DbInstanceDto }>('POST', `/db-snapshots/${snapshotId}/restore`, {
        id: uniqueName(`${NAME_PREFIX}-up-rest`),
        instanceClass: 'db.t4g.micro',
        ...groups,
      }),
      await send<{ instance: DbInstanceDto }>(
        'POST',
        `/db-instances/${upgradedId}/restore-point-in-time`,
        { id: uniqueName(`${NAME_PREFIX}-up-pitr`), ...groups },
      ),
      await send<{ instance: DbInstanceDto }>('POST', `/db-instances/${upgradedId}/read-replicas`, {
        id: uniqueName(`${NAME_PREFIX}-up-rr`),
        instanceClass: 'db.t4g.micro',
        ...groups,
      }),
    ];

    // Assert
    expect(optionGroups.map((group) => group.name)).not.toContain('default:postgres-16');
    expect(parameterGroups.map((group) => group.name)).not.toContain('default.postgres16');
    for (const { status, body } of restores) {
      expect(status).toBe(201);
      expect(body.instance).toMatchObject({
        engineVersion: '17.9',
        optionGroups: [expect.objectContaining({ name: 'default:postgres-17' })],
        parameterGroups: [expect.objectContaining({ name: 'default.postgres17' })],
      });
    }
  }, 60_000);

  it('should upgrade with the default groups of the new major version', async () => {
    // Arrange
    const id = uniqueName(`${NAME_PREFIX}-upg`);
    await send('POST', '/db-instances', {
      id,
      engine: 'postgres',
      engineVersion: '16.4',
      instanceClass: 'db.t4g.micro',
      storageType: 'gp3',
      allocatedStorage: 20,
      masterUsername: 'postgres',
      masterPassword: PASSWORD,
    });
    await waitForInstance(id);

    // Act
    const upgrade = await send('PATCH', `/db-instances/${id}`, {
      engineVersion: '17.9',
      parameterGroupName: 'default.postgres17',
      optionGroupName: 'default:postgres-17',
      applyImmediately: true,
    });
    await settle();
    await waitForInstance(id);

    // Assert
    expect(upgrade.status).toBe(200);
    const { body } = await send<{ instance: DbInstanceDto }>('GET', `/db-instances/${id}`);
    expect(body.instance).toMatchObject({
      engineVersion: '17.9',
      optionGroups: [expect.objectContaining({ name: 'default:postgres-17' })],
      parameterGroups: [expect.objectContaining({ name: 'default.postgres17' })],
    });
  }, 60_000);

  it('should migrate a MySQL snapshot to an encrypted Aurora cluster', async () => {
    // Arrange
    const mysqlId = uniqueName(`${NAME_PREFIX}-my`);
    await send('POST', '/db-instances', {
      id: mysqlId,
      engine: 'mysql',
      engineVersion: '8.0.39',
      instanceClass: 'db.t4g.micro',
      storageType: 'gp3',
      allocatedStorage: 20,
      masterUsername: 'lcadmin',
      masterPassword: PASSWORD,
      storageEncrypted: false,
      backupRetentionPeriod: 0,
    });
    await waitForInstance(mysqlId);
    const snapshotId = uniqueName(`${NAME_PREFIX}-mysnap`);
    await rds().send(
      new CreateDBSnapshotCommand({
        DBSnapshotIdentifier: snapshotId,
        DBInstanceIdentifier: mysqlId,
      }),
    );
    snapshots.push(snapshotId);
    await waitUntilDBSnapshotAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBSnapshotIdentifier: snapshotId },
    );
    const clusterId = uniqueName(`${NAME_PREFIX}-mig`);

    // Act
    const migrated = await send<{ cluster: DbClusterDto; instances: DbInstanceDto[] }>(
      'POST',
      `/db-snapshots/${snapshotId}/migrate`,
      {
        id: clusterId,
        engineVersion: '8.0.mysql_aurora.3.10.3',
        kmsKeyId: 'alias/aws/rds',
        writer: { instanceClass: 'db.r7g.large', publiclyAccessible: false },
      },
    );

    // Assert
    expect(migrated.status).toBe(201);
    expect(migrated.body.cluster).toMatchObject({
      id: clusterId,
      engine: 'aurora-mysql',
      engineVersion: '8.0.mysql_aurora.3.10.3',
      masterUsername: 'lcadmin',
      storageEncrypted: true,
    });
    expect(migrated.body.instances.map((instance) => instance.id)).toEqual([
      `${clusterId}-instance-1`,
    ]);
  });

  it('should list the pickers of the create form', async () => {
    const subnetGroups = await send<{ subnetGroups: { name: string }[] }>(
      'GET',
      '/create-options/subnet-groups',
    );
    const parameterGroups = await send<{ parameterGroups: { name: string }[] }>(
      'GET',
      '/create-options/parameter-groups?family=postgres18',
    );
    const optionGroups = await send<{ optionGroups: { name: string }[] }>(
      'GET',
      '/create-options/option-groups?engine=mysql&majorVersion=8.4',
    );
    const certificates = await send<{ certificates: { id: string; isDefault: boolean }[] }>(
      'GET',
      '/create-options/certificates',
    );

    expect(subnetGroups.body.subnetGroups.map((group) => group.name)).toContain('default');
    expect(parameterGroups.body.parameterGroups[0]?.name).toBe('default.postgres18');
    expect(optionGroups.body.optionGroups.map((group) => group.name)).toContain(
      'default:mysql-8-4',
    );
    expect(certificates.body.certificates.find((certificate) => certificate.isDefault)?.id).toBe(
      'rds-ca-rsa2048-g1',
    );
  });
});
