import {
  CreateDBClusterCommand,
  CreateDBInstanceCommand,
  DeleteDBClusterCommand,
  DeleteDBClusterSnapshotCommand,
  DeleteDBInstanceCommand,
  DeleteDBSnapshotCommand,
  RDSClient,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { DbClusterDto, DbInstanceDto } from '../shared/rds-dtos.js';
import type {
  ClusterEndpointDto,
  DatabaseSnapshotDto,
  LogFileDto,
  RdsEventDto,
  RecommendationDto,
} from './databases-service.js';

const NAME_PREFIX = 'lc-rds-databases';
const PASSWORD = 'LcTest-Pass1';
// docker-compose.yml publishes the emulator's listener range on loopback
const LISTENER_PORT_MIN = 9300;
const LISTENER_PORT_MAX = 9349;
const WAIT_SECONDS = 20;
const POLL_INTERVAL_MS = 150;
const SETTLE_TIMEOUT_MS = 10_000;

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const rds = clients.provider('rds-databases-live-test', (baseConfig) => new RDSClient(baseConfig));
const app = liveApp();

const createdInstances: string[] = [];
const createdClusters: string[] = [];
const createdSnapshots: string[] = [];
const createdClusterSnapshots: string[] = [];

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/rds${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
  };
}

async function getInstance(id: string): Promise<DbInstanceDto | null> {
  const response = await call(`/db-instances/${id}`);
  return response.status === 404 ? null : (response.body?.instance as DbInstanceDto);
}

async function getCluster(id: string): Promise<DbClusterDto | null> {
  const response = await call(`/db-clusters/${id}`);
  return response.status === 404 ? null : (response.body?.cluster as DbClusterDto);
}

/** Polls until `read` answers something `isDone` accepts; the emulator settles in ~330 ms. */
async function waitFor<Value>(
  read: () => Promise<Value>,
  isDone: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (isDone(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function createInstance(id: string, input: Partial<CreateDBInstanceCommand['input']>) {
  await rds().send(
    new CreateDBInstanceCommand({
      DBInstanceIdentifier: id,
      DBInstanceClass: 'db.t3.micro',
      ...input,
    } as CreateDBInstanceCommand['input']),
  );
  createdInstances.push(id);
  await waitUntilDBInstanceAvailable(
    { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
    { DBInstanceIdentifier: id },
  );
}

describeLive('RDS databases routes (live)', () => {
  const postgresId = uniqueName(`${NAME_PREFIX}-pg`);
  const clusterId = uniqueName(`${NAME_PREFIX}-apg`);
  const writerId = `${clusterId}-1`;
  const readerId = `${clusterId}-2`;

  beforeAll(async () => {
    await createInstance(postgresId, {
      Engine: 'postgres',
      AllocatedStorage: 20,
      MasterUsername: 'postgres',
      MasterUserPassword: PASSWORD,
      BackupRetentionPeriod: 1,
    });
    await rds().send(
      new CreateDBClusterCommand({
        DBClusterIdentifier: clusterId,
        Engine: 'aurora-postgresql',
        MasterUsername: 'postgres',
        MasterUserPassword: PASSWORD,
        ServerlessV2ScalingConfiguration: { MinCapacity: 0.5, MaxCapacity: 2 },
      }),
    );
    createdClusters.push(clusterId);
    for (const id of [writerId, readerId]) {
      await createInstance(id, {
        Engine: 'aurora-postgresql',
        DBClusterIdentifier: clusterId,
        DBInstanceClass: 'db.serverless',
      });
    }
  });

  afterAll(async () => {
    const ignore = () => undefined;
    for (const id of createdInstances) {
      await rds()
        .send(new DeleteDBInstanceCommand({ DBInstanceIdentifier: id, SkipFinalSnapshot: true }))
        .catch(ignore);
    }
    for (const id of createdClusters) {
      await rds()
        .send(new DeleteDBClusterCommand({ DBClusterIdentifier: id, SkipFinalSnapshot: true }))
        .catch(ignore);
    }
    // Snapshots can be deleted once their source is gone
    await new Promise((resolve) => setTimeout(resolve, 1000));
    for (const id of createdSnapshots) {
      await rds()
        .send(new DeleteDBSnapshotCommand({ DBSnapshotIdentifier: id }))
        .catch(ignore);
    }
    for (const id of createdClusterSnapshots) {
      await rds()
        .send(new DeleteDBClusterSnapshotCommand({ DBClusterSnapshotIdentifier: id }))
        .catch(ignore);
    }
  });

  it('should stop an instance with a snapshot and start it again', async () => {
    const snapshotId = `${postgresId}-stop`;
    createdSnapshots.push(snapshotId);

    const stop = await call(`/db-instances/${postgresId}/stop`, 'POST', { snapshotId });
    expect(stop.status).toBe(204);
    const stopped = await waitFor(
      () => getInstance(postgresId),
      (instance) => instance?.status === 'stopped',
    );
    expect(stopped?.status).toBe('stopped');

    const snapshots = await call(`/db-instances/${postgresId}/snapshots`);
    expect((snapshots.body?.snapshots as DatabaseSnapshotDto[]).map((s) => s.id)).toContain(
      snapshotId,
    );

    const reboot = await call(`/db-instances/${postgresId}/reboot`, 'POST', {});
    expect(reboot.status).toBe(409);

    const start = await call(`/db-instances/${postgresId}/start`, 'POST');
    expect(start.status).toBe(204);
    const started = await waitFor(
      () => getInstance(postgresId),
      (instance) => instance?.status === 'available',
    );
    expect(started?.status).toBe('available');
  });

  it('should reboot an instance and record its events', async () => {
    const reboot = await call(`/db-instances/${postgresId}/reboot`, 'POST', {});
    expect(reboot.status).toBe(204);
    await waitFor(
      () => getInstance(postgresId),
      (instance) => instance?.status === 'available',
    );

    const events = await call(`/db-instances/${postgresId}/events`);

    const messages = (events.body?.events as RdsEventDto[]).map((event) => event.message);
    expect(messages).toEqual(
      expect.arrayContaining(['DB instance created', 'DB instance stopped']),
    );
  });

  it('should list and read the instance log file', async () => {
    const logs = await call(`/db-instances/${postgresId}/logs`);
    const [logFile] = logs.body?.logFiles as LogFileDto[];
    expect(logFile?.name).toBe('error/postgresql.log');

    const content = await call(
      `/db-instances/${postgresId}/logs/content?fileName=${encodeURIComponent(logFile?.name ?? '')}`,
    );

    expect(content.body?.content).toContain(postgresId);
  });

  it('should list the recommendations and the empty pending maintenance', async () => {
    const recommendations = await call(`/db-instances/${postgresId}/recommendations`);
    const maintenance = await call(`/db-clusters/${clusterId}/pending-maintenance-actions`);

    expect((recommendations.body?.recommendations as RecommendationDto[]).length).toBeGreaterThan(
      0,
    );
    expect(maintenance.body?.actions).toEqual([]);
  });

  it('should list the writer and reader endpoints on a dialable port', async () => {
    const response = await call(`/db-clusters/${clusterId}/endpoints`);

    const endpoints = response.body?.endpoints as ClusterEndpointDto[];
    expect(endpoints.map((endpoint) => endpoint.type)).toEqual(
      expect.arrayContaining(['WRITER', 'READER']),
    );
    for (const endpoint of endpoints) {
      expect(endpoint.address).toBe('127.0.0.1');
      expect(endpoint.port).toBeGreaterThanOrEqual(LISTENER_PORT_MIN);
      expect(endpoint.port).toBeLessThanOrEqual(LISTENER_PORT_MAX);
    }
  });

  it('should fail over to the reader it names', async () => {
    const response = await call(`/db-clusters/${clusterId}/failover`, 'POST', {
      targetInstanceId: readerId,
    });
    expect(response.status).toBe(204);

    const cluster = await waitFor(
      () => getCluster(clusterId),
      (value) => value?.members.find((member) => member.isWriter)?.instanceId === readerId,
    );
    expect(cluster?.members.find((member) => member.isWriter)?.instanceId).toBe(readerId);
  });

  it('should stop and start a cluster with its members', async () => {
    await waitFor(
      () => getCluster(clusterId),
      (cluster) => cluster?.status === 'available',
    );
    expect((await call(`/db-clusters/${clusterId}/stop`, 'POST')).status).toBe(204);
    const stoppedMember = await waitFor(
      () => getInstance(writerId),
      (instance) => instance?.status === 'stopped',
    );
    expect(stoppedMember?.status).toBe('stopped');

    expect((await call(`/db-clusters/${clusterId}/start`, 'POST')).status).toBe(204);
    const cluster = await waitFor(
      () => getCluster(clusterId),
      (value) => value?.status === 'available',
    );
    expect(cluster?.status).toBe('available');
  });

  it('should delete a cluster member without snapshot settings', async () => {
    await waitFor(
      () => getInstance(writerId),
      (instance) => instance?.status === 'available',
    );

    const response = await call(`/db-instances/${writerId}`, 'DELETE', {
      deleteAutomatedBackups: true,
    });

    expect(response.status).toBe(204);
    const gone = await waitFor(
      () => getInstance(writerId),
      (instance) => instance === null,
    );
    expect(gone).toBeNull();
  });

  it('should delete a cluster with its instances and a final snapshot', async () => {
    const finalSnapshotId = `${clusterId}-final`;
    createdClusterSnapshots.push(finalSnapshotId);

    const response = await call(`/db-clusters/${clusterId}`, 'DELETE', {
      finalSnapshotId,
      deleteAutomatedBackups: true,
    });

    expect(response.status).toBe(204);
    const gone = await waitFor(
      () => getCluster(clusterId),
      (cluster) => cluster === null,
    );
    expect(gone).toBeNull();
    expect(await getInstance(readerId)).toBeNull();
    const snapshots = await call(`/db-clusters/${clusterId}/snapshots`);
    expect((snapshots.body?.snapshots as DatabaseSnapshotDto[]).map((s) => s.id)).toEqual([
      finalSnapshotId,
    ]);
  });

  it('should delete an instance without a final snapshot', async () => {
    const response = await call(`/db-instances/${postgresId}`, 'DELETE', {
      deleteAutomatedBackups: true,
    });

    expect(response.status).toBe(204);
    const gone = await waitFor(
      () => getInstance(postgresId),
      (instance) => instance === null,
    );
    expect(gone).toBeNull();
  });
});
