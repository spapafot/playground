import {
  DeleteTaskDefinitionsCommand,
  DeregisterTaskDefinitionCommand,
  ECSClient,
  RegisterTaskDefinitionCommand,
} from '@aws-sdk/client-ecs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { TaskSummary } from '../tasks/tasks-service.js';
import type { ServiceDetail, ServiceSummary } from './services-service.js';

const IMAGE = 'public.ecr.aws/docker/library/nginx:latest';
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const POLL_INTERVAL_MS = 300;
// Tasks run after about 1.5 s; the first pull of an image can take longer
const SETTLE_TIMEOUT_MS = 30_000;
const DELETE_TIMEOUT_MS = 15_000;
const SLOW_TEST_TIMEOUT_MS = 60_000;

const app = liveApp();
// Task definitions are registered straight in the emulator, so these tests do not depend on the
// task definitions area
const config = loadConfig();
const getEcs = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ecs-services-live-seed',
  (baseConfig) => new ECSClient(baseConfig),
);

const clusterName = uniqueName('lc-ecs-svc-cl');
const family = uniqueName('lc-ecs-svc-td');
const servicesPath = `/api/ecs/clusters/${clusterName}/services`;
const registeredRevisions: number[] = [];
const createdServices: string[] = [];
let subnets: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  const body = (await response.json()) as Body;
  expect(response.status, `${path}: ${JSON.stringify(body)}`).toBe(200);
  return body;
}

async function waitFor<Value>(read: () => Promise<Value>, isDone: (value: Value) => boolean) {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (isDone(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function registerRevision(): Promise<number> {
  const response = await getEcs().send(
    new RegisterTaskDefinitionCommand({
      family,
      requiresCompatibilities: ['FARGATE'],
      networkMode: 'awsvpc',
      cpu: '256',
      memory: '512',
      containerDefinitions: [{ name: 'web', image: IMAGE, essential: true }],
    }),
  );
  const revision = response.taskDefinition?.revision ?? 0;
  registeredRevisions.push(revision);
  return revision;
}

async function defaultSubnets(): Promise<string[]> {
  const { vpcs } = await readJson<{ vpcs: { vpcId: string; isDefault: boolean }[] }>(
    '/api/ec2/network/vpcs',
  );
  const vpcId = vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
  const body = await readJson<{ subnets: { subnetId: string }[] }>(
    `/api/ec2/network/subnets?vpcId=${vpcId}`,
  );
  return body.subnets.slice(0, 2).map((subnet) => subnet.subnetId);
}

function getService(serviceName: string) {
  return readJson<{ service: ServiceDetail }>(`${servicesPath}/${serviceName}`).then(
    (body) => body.service,
  );
}

async function createService(body: Record<string, unknown>): Promise<ServiceDetail> {
  const response = await send(servicesPath, 'POST', {
    desiredCount: 1,
    launchType: 'FARGATE',
    deployment: {
      minimumHealthyPercent: 100,
      maximumPercent: 200,
      circuitBreaker: { enable: true, rollback: true },
    },
    network: { subnets, securityGroups: [], assignPublicIp: true },
    ...body,
  });
  const result = (await response.json()) as { service: ServiceDetail };
  expect(response.status, JSON.stringify(result)).toBe(201);
  createdServices.push(result.service.serviceName);
  return result.service;
}

async function deleteClusterWithRetry(): Promise<void> {
  const deadline = Date.now() + DELETE_TIMEOUT_MS;
  for (;;) {
    const response = await send(`/api/ecs/clusters/${clusterName}`, 'DELETE');
    if (response.status !== HTTP_CONFLICT || Date.now() > deadline) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function stopRemainingTasks(): Promise<void> {
  const { tasks } = await readJson<{ tasks: TaskSummary[] }>(
    `/api/ecs/clusters/${clusterName}/tasks`,
  );
  if (tasks.length === 0) return;
  await send(`/api/ecs/clusters/${clusterName}/tasks/stop`, 'POST', {
    taskIds: tasks.map((task) => task.taskId),
  });
}

describeLive('ECS services against the emulator', () => {
  beforeAll(async () => {
    const response = await send('/api/ecs/clusters', 'POST', {
      clusterName,
      containerInsights: 'disabled',
    });
    expect(response.status).toBe(201);
    await registerRevision();
    subnets = await defaultSubnets();
  });

  afterAll(async () => {
    for (const serviceName of createdServices) {
      await send(`${servicesPath}/${serviceName}?force=true`, 'DELETE');
    }
    await stopRemainingTasks();
    await deleteClusterWithRetry();
    const definitions = registeredRevisions.map((revision) => `${family}:${revision}`);
    for (const taskDefinition of definitions) {
      await getEcs().send(new DeregisterTaskDefinitionCommand({ taskDefinition }));
    }
    if (definitions.length > 0) {
      await getEcs().send(new DeleteTaskDefinitionsCommand({ taskDefinitions: definitions }));
    }
  });

  it(
    'should create a service whose deployment completes with one running task',
    async () => {
      // Arrange
      const serviceName = uniqueName('lc-ecs-svc');

      // Act
      const created = await createService({
        serviceName,
        taskDefinition: `${family}:1`,
        tags: { team: 'ecs' },
      });
      const settled = await waitFor(
        () => getService(serviceName),
        (service) => service.runningCount === 1 && service.rolloutState === 'COMPLETED',
      );

      // Assert
      expect(created).toMatchObject({
        serviceName,
        clusterName,
        status: 'ACTIVE',
        launchType: 'FARGATE',
        taskDefinition: `${family}:1`,
        desiredCount: 1,
        tags: { team: 'ecs' },
        networkConfiguration: { subnets, assignPublicIp: true },
        deploymentConfiguration: {
          minimumHealthyPercent: 100,
          maximumPercent: 200,
          circuitBreaker: { enable: true, rollback: true },
        },
      });
      expect(settled).toMatchObject({ runningCount: 1, pendingCount: 0 });
      expect(settled.deployments[0]).toMatchObject({
        status: 'PRIMARY',
        rolloutState: 'COMPLETED',
      });
      expect(settled.events.map((event) => event.message)).toContain(
        `(service ${serviceName}) has reached a steady state.`,
      );

      const { services } = await readJson<{ services: ServiceSummary[] }>(servicesPath);
      expect(services.map((service) => service.serviceName)).toContain(serviceName);
      const { tasks } = await readJson<{ tasks: TaskSummary[] }>(
        `/api/ecs/clusters/${clusterName}/tasks?serviceName=${serviceName}`,
      );
      expect(tasks[0]).toMatchObject({ group: `service:${serviceName}`, launchType: 'FARGATE' });
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'should scale a service and roll out a new revision with force new deployment',
    async () => {
      // Arrange
      const serviceName = uniqueName('lc-ecs-svc');
      await createService({ serviceName, taskDefinition: family });
      const revision = await registerRevision();

      // Act
      const scaled = await send(`${servicesPath}/${serviceName}`, 'PATCH', { desiredCount: 2 });
      const rolled = await send(`${servicesPath}/${serviceName}`, 'PATCH', {
        taskDefinition: `${family}:${revision}`,
        forceNewDeployment: true,
      });

      // Assert
      expect(scaled.status).toBe(200);
      expect(rolled.status).toBe(200);
      const { service } = (await rolled.json()) as { service: ServiceDetail };
      expect(service.desiredCount).toBe(2);
      expect(service.taskDefinition).toBe(`${family}:${revision}`);
      expect(service.deployments[0]).toMatchObject({
        status: 'PRIMARY',
        taskDefinition: `${family}:${revision}`,
      });
      expect(service.deployments.length).toBeGreaterThanOrEqual(2);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it('should create a service on a FARGATE_SPOT capacity provider strategy', async () => {
    // Arrange
    const serviceName = uniqueName('lc-ecs-svc');
    const strategy = [{ capacityProvider: 'FARGATE_SPOT', weight: 1, base: 0 }];

    // Act
    const service = await createService({
      serviceName,
      taskDefinition: `${family}:1`,
      launchType: undefined,
      capacityProviderStrategy: strategy,
      deployment: {
        minimumHealthyPercent: 50,
        maximumPercent: 150,
        circuitBreaker: { enable: false, rollback: false },
      },
    });

    // Assert
    expect(service.capacityProviderStrategy).toEqual(strategy);
    expect(service.deploymentConfiguration).toMatchObject({
      minimumHealthyPercent: 50,
      maximumPercent: 150,
      circuitBreaker: { enable: false, rollback: false },
    });
  });

  it('should replace the service tags', async () => {
    // Arrange
    const serviceName = uniqueName('lc-ecs-svc');
    await createService({ serviceName, taskDefinition: `${family}:1`, tags: { old: '1' } });

    // Act
    const response = await send(`${servicesPath}/${serviceName}/tags`, 'PUT', {
      tags: { team: 'ecs' },
    });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await getService(serviceName)).tags).toEqual({ team: 'ecs' });
  });

  it('should answer 409 with the name for a taken service name', async () => {
    // Arrange
    const serviceName = uniqueName('lc-ecs-svc');
    await createService({ serviceName, taskDefinition: `${family}:1` });

    // Act
    const response = await send(servicesPath, 'POST', {
      serviceName,
      taskDefinition: `${family}:1`,
      desiredCount: 1,
      launchType: 'FARGATE',
      deployment: {
        minimumHealthyPercent: 100,
        maximumPercent: 200,
        circuitBreaker: { enable: false, rollback: false },
      },
      network: { subnets, assignPublicIp: true },
    });

    // Assert
    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toEqual({
      error: {
        code: 'ServiceAlreadyExistsException',
        message: `The cluster already has a service named ${serviceName}.`,
      },
    });
  });

  it('should refuse to delete the cluster with 409 while a service is active', async () => {
    // Arrange
    const serviceName = uniqueName('lc-ecs-svc');
    await createService({ serviceName, taskDefinition: `${family}:1` });

    // Act
    const response = await send(`/api/ecs/clusters/${clusterName}`, 'DELETE');

    // Assert
    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toMatchObject({
      error: { code: 'ClusterContainsServicesException' },
    });
  });

  it(
    'should delete a service without force by scaling it to 0, then answer 404 once inactive',
    async () => {
      // Arrange
      const serviceName = uniqueName('lc-ecs-svc');
      await createService({ serviceName, taskDefinition: `${family}:1` });

      // Act
      const response = await send(`${servicesPath}/${serviceName}`, 'DELETE');
      const finalStatus = await waitFor(
        async () => (await send(`${servicesPath}/${serviceName}`)).status,
        (status) => status === HTTP_NOT_FOUND,
      );

      // Assert
      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(finalStatus).toBe(HTTP_NOT_FOUND);
      const { services } = await readJson<{ services: ServiceSummary[] }>(servicesPath);
      expect(services.map((service) => service.serviceName)).not.toContain(serviceName);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it('should answer 404 for a missing service, cluster and task definition', async () => {
    // Act
    const missingService = await send(`${servicesPath}/lc-ecs-svc-missing`);
    const missingCluster = await send(
      `/api/ecs/clusters/${uniqueName('lc-ecs-svc-missing')}/services`,
    );
    const missingTaskDefinition = await send(servicesPath, 'POST', {
      serviceName: uniqueName('lc-ecs-svc'),
      taskDefinition: `${uniqueName('lc-ecs-svc-none')}:1`,
      desiredCount: 1,
      launchType: 'FARGATE',
      deployment: {
        minimumHealthyPercent: 100,
        maximumPercent: 200,
        circuitBreaker: { enable: false, rollback: false },
      },
      network: { subnets, assignPublicIp: true },
    });

    // Assert
    expect(missingService.status).toBe(HTTP_NOT_FOUND);
    expect(missingCluster.status).toBe(HTTP_NOT_FOUND);
    expect(missingTaskDefinition.status).toBe(HTTP_NOT_FOUND);
  });
});
