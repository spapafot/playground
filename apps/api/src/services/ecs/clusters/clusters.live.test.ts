import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ClusterDetail, ClusterSummary } from './clusters-service.js';

const BASE = '/api/ecs/clusters';
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const RETRY_INTERVAL_MS = 250;
// DeleteCluster answers 409 UpdateInProgressException for about 0.5 s after CreateCluster
const DELETE_TIMEOUT_MS = 10_000;

const app = liveApp();
const createdClusters: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getCluster(name: string): Promise<ClusterDetail> {
  const response = await send(`/${name}`);
  const body = (await response.json()) as { cluster: ClusterDetail };
  expect(response.status, JSON.stringify(body)).toBe(200);
  return body.cluster;
}

async function createCluster(body: Record<string, unknown>): Promise<ClusterDetail> {
  const response = await send('', 'POST', body);
  const result = (await response.json()) as { cluster: ClusterDetail };
  expect(response.status, JSON.stringify(result)).toBe(201);
  createdClusters.push(result.cluster.clusterName);
  return result.cluster;
}

/** Retries while the cluster is busy; answers the last status (204, or 404 when already gone). */
async function deleteCluster(name: string): Promise<number> {
  const deadline = Date.now() + DELETE_TIMEOUT_MS;
  for (;;) {
    const response = await send(`/${name}`, 'DELETE');
    if (response.status !== HTTP_CONFLICT || Date.now() > deadline) return response.status;
    await new Promise((resolve) => setTimeout(resolve, RETRY_INTERVAL_MS));
  }
}

describeLive('ECS clusters against the emulator', () => {
  afterAll(async () => {
    for (const name of createdClusters) await deleteCluster(name);
  });

  it('should create a Fargate cluster with its settings, configuration and tags', async () => {
    // Arrange
    const clusterName = uniqueName('lc-ecs-cl');

    // Act
    const cluster = await createCluster({
      clusterName,
      containerInsights: 'enhanced',
      executeCommand: {
        kmsKeyId: 'alias/lc-ecs-exec',
        logging: 'OVERRIDE',
        cloudWatchLogGroupName: '/lc-ecs/exec',
      },
      managedStorage: { fargateEphemeralStorageKmsKeyId: 'alias/lc-ecs-storage' },
      tags: { team: 'ecs', empty: '' },
    });

    // Assert
    expect(cluster).toMatchObject({
      clusterName,
      status: 'ACTIVE',
      containerInsights: 'enhanced',
      capacityProviders: ['FARGATE', 'FARGATE_SPOT'],
      defaultCapacityProviderStrategy: [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }],
      executeCommand: {
        kmsKeyId: 'alias/lc-ecs-exec',
        logging: 'OVERRIDE',
        cloudWatchLogGroupName: '/lc-ecs/exec',
        s3BucketName: null,
      },
      managedStorage: {
        kmsKeyId: null,
        fargateEphemeralStorageKmsKeyId: 'alias/lc-ecs-storage',
      },
      capacityProviderDetails: [
        { name: 'FARGATE', type: 'FARGATE', status: 'ACTIVE' },
        { name: 'FARGATE_SPOT', type: 'FARGATE_SPOT', status: 'ACTIVE' },
      ],
      tags: { team: 'ecs', empty: '' },
      activeServicesCount: 0,
      runningTasksCount: 0,
      drainingServicesCount: 0,
    });
  });

  it('should list the new cluster and answer 409 for a second create with its name', async () => {
    // Arrange
    const clusterName = uniqueName('lc-ecs-cl');
    await createCluster({ clusterName, containerInsights: 'disabled' });

    // Act
    const list = await send('');
    const duplicate = await send('', 'POST', { clusterName, containerInsights: 'disabled' });

    // Assert
    const { clusters } = (await list.json()) as { clusters: ClusterSummary[] };
    expect(clusters.find((cluster) => cluster.clusterName === clusterName)).toMatchObject({
      status: 'ACTIVE',
      containerInsights: 'disabled',
    });
    expect(duplicate.status).toBe(HTTP_CONFLICT);
  });

  it('should update Container Insights and ECS Exec logging', async () => {
    // Arrange
    const clusterName = uniqueName('lc-ecs-cl');
    await createCluster({
      clusterName,
      containerInsights: 'enabled',
      executeCommand: { logging: 'DEFAULT' },
    });

    // Act
    const response = await send(`/${clusterName}`, 'PATCH', {
      containerInsights: 'disabled',
      executeCommand: { logging: 'NONE' },
    });

    // Assert
    expect(response.status).toBe(200);
    const updated = await getCluster(clusterName);
    expect(updated.containerInsights).toBe('disabled');
    expect(updated.executeCommand).toMatchObject({ logging: 'NONE', kmsKeyId: null });
  });

  it('should replace the cluster tags', async () => {
    // Arrange
    const clusterName = uniqueName('lc-ecs-cl');
    await createCluster({ clusterName, containerInsights: 'disabled', tags: { old: '1' } });

    // Act
    const response = await send(`/${clusterName}/tags`, 'PUT', { tags: { team: 'ecs' } });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await getCluster(clusterName)).tags).toEqual({ team: 'ecs' });
  });

  it('should delete a cluster, then answer 404 for it and leave it out of the list', async () => {
    // Arrange
    const clusterName = uniqueName('lc-ecs-cl');
    await createCluster({ clusterName, containerInsights: 'disabled' });

    // Act
    const status = await deleteCluster(clusterName);

    // Assert
    expect(status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/${clusterName}`)).status).toBe(HTTP_NOT_FOUND);
    const { clusters } = (await (await send('')).json()) as { clusters: ClusterSummary[] };
    expect(clusters.some((cluster) => cluster.clusterName === clusterName)).toBe(false);
  });

  it('should answer 404 for a cluster that never existed and 400 for an invalid name', async () => {
    // Act
    const missing = await send(`/${uniqueName('lc-ecs-cl-missing')}`);
    const missingDelete = await send(`/${uniqueName('lc-ecs-cl-missing')}`, 'DELETE');
    const invalid = await send('', 'POST', {
      clusterName: 'bad name!',
      containerInsights: 'disabled',
    });

    // Assert
    expect(missing.status).toBe(HTTP_NOT_FOUND);
    expect(missingDelete.status).toBe(HTTP_NOT_FOUND);
    expect(invalid.status).toBe(400);
  });
});
